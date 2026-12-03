"""
e-RaktKosh vs Life-Link Database Coverage Auditor
================================================
Compares ALL 36 Indian States & Union Territories between official e-RaktKosh
APIs and Life-Link's Supabase `public.blood_banks` table (or local JSON fallback):

  1. Open Blood Center Directory API (`/eraktkosh/bloodbank/nearest?stateCode=...&districtCode=-1`)
     -> Includes all licensed Blood Banks AND Blood Storage Units (BSUs)
  2. Live Stock Availability API (`/eraktkosh/blood-availability?stateCode=...`)
     -> Stock-reporting blood banks only

Matches each e-RaktKosh facility against Supabase `blood_banks` using state-scoped
multi-signal scoring (reusing normalization & Jaro-Winkler helpers from enrich_blood_banks.py):
  - Last-10-digit phone candidates + name similarity
  - Email exact match (when column exists in DB) + name similarity
  - Jaro-Winkler normalized name similarity + address token overlap / uniqueness

Outputs:
  - Console summary across all 36 States/UTs
  - reports/eraktkosh_audit_summary.json
  - reports/eraktkosh_missing_banks.csv

Usage:
  python scripts/audit_eraktkosh_coverage.py [--local-json] [--out-dir reports]
"""

from __future__ import annotations

import argparse
import concurrent.futures
import csv
import json
import math
import re
import sys
import time
import urllib.error
import urllib.request
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPTS_DIR.parent
sys.path.insert(0, str(SCRIPTS_DIR))

from enrich_blood_banks import (  # noqa: E402
    ADDRESS_WEIGHT,
    EMAIL_WEIGHT,
    NAME_WEIGHT,
    PHONE_WEIGHT,
    THRESHOLD_ADDRESS_HIGH,
    THRESHOLD_EMAIL_NAME,
    THRESHOLD_NAME_HIGH,
    THRESHOLD_NAME_UNIQUE,
    THRESHOLD_PHONE_NAME,
    jaro_winkler,
    norm_address_tokens,
    norm_email,
    norm_phone,
    norm_text,
)

_CANONICAL_STATES = {
    "andaman and nicobar": "andaman and nicobar islands",
    "jammu & kashmir": "jammu and kashmir",
    "orissa": "odisha",
    "pondicherry": "puducherry",
    "nct of delhi": "delhi",
}


def canonical_state_key(raw: str | None) -> str:
    if not raw:
        return ""
    k = str(raw).strip().lower()
    return _CANONICAL_STATES.get(k, k)
from import_staging import load_env  # noqa: E402
from scrape_national_stock import DEFAULT_USER_AGENT  # noqa: E402

DIRECTORY_API = "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/eraktkosh/bloodbank/nearest"
AVAILABILITY_API = "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/eraktkosh/blood-availability"

# Canonical 36 Indian States & UTs (Dadra/Daman share portal stateCode "25")
OFFICIAL_36_STATES: list[tuple[str, str]] = [
    ("Andaman and Nicobar Islands", "35"),
    ("Andhra Pradesh", "28"),
    ("Arunachal Pradesh", "12"),
    ("Assam", "18"),
    ("Bihar", "10"),
    ("Chandigarh", "94"),
    ("Chhattisgarh", "22"),
    ("Dadra and Nagar Haveli and Daman and Diu", "25"),
    ("Delhi", "97"),
    ("Goa", "30"),
    ("Gujarat", "24"),
    ("Haryana", "96"),
    ("Himachal Pradesh", "92"),
    ("Jammu and Kashmir", "91"),
    ("Jharkhand", "20"),
    ("Karnataka", "29"),
    ("Kerala", "32"),
    ("Ladakh", "37"),
    ("Lakshadweep", "31"),
    ("Madhya Pradesh", "23"),
    ("Maharashtra", "27"),
    ("Manipur", "14"),
    ("Meghalaya", "17"),
    ("Mizoram", "15"),
    ("Nagaland", "13"),
    ("Odisha", "21"),
    ("Puducherry", "34"),
    ("Punjab", "93"),
    ("Rajasthan", "98"),
    ("Sikkim", "11"),
    ("Tamil Nadu", "33"),
    ("Telangana", "36"),
    ("Tripura", "16"),
    ("Uttar Pradesh", "99"),
    ("Uttarakhand", "95"),
    ("West Bengal", "19"),
]

_DIST_RE = re.compile(r"(?:^|,\s*|\s+)dist(?:rict)?\.?\s+([A-Za-z0-9\s().&-]{2,45})$", re.I)


def extract_district(address: str) -> str:
    """Extract trailing 'Dist. <Name>' from an e-RaktKosh address when present."""
    if not address:
        return ""
    m = _DIST_RE.search(address.strip())
    return m.group(1).strip(" ,.-") if m else ""


def extract_phone_candidates(raw: str | None) -> set[str]:
    """Return all normalized last-10-digit/short phone tokens from slash/comma strings."""
    if not raw:
        return set()
    tokens: set[str] = set()
    for part in re.split(r"[/,;|\s]+", str(raw)):
        digits = norm_phone(part)
        if len(digits) >= 7:
            tokens.add(digits)
    joined = norm_phone(raw)
    if len(joined) >= 7:
        tokens.add(joined)
    return tokens


def fetch_json(url: str, timeout: int = 30, retries: int = 3) -> list[dict[str, Any]]:
    """Fetch a public e-RaktKosh JSON array with exponential backoff on transient failures."""
    hdrs = {"User-Agent": DEFAULT_USER_AGENT, "Accept": "application/json"}
    for attempt in range(1, retries + 1):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8", "replace"))
                return data if isinstance(data, list) else []
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            if attempt == retries:
                print(f"  [WARN] Failed {url}: {exc}", file=sys.stderr)
                return []
            time.sleep(1.5 * attempt)
    return []


def load_supabase_banks(supabase_url: str, supabase_key: str) -> list[dict[str, Any]]:
    """Fetch all rows from public.blood_banks via read-only REST pagination."""
    rows: list[dict[str, Any]] = []
    base = supabase_url.rstrip("/")
    for offset in range(0, 15000, 1000):
        url = f"{base}/rest/v1/blood_banks?select=*"
        req = urllib.request.Request(
            url,
            headers={
                "apikey": supabase_key,
                "Authorization": f"Bearer {supabase_key}",
                "Range": f"{offset}-{offset + 999}",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            chunk = json.loads(resp.read().decode("utf-8"))
        if not isinstance(chunk, list) or not chunk:
            break
        rows.extend(chunk)
        if len(chunk) < 1000:
            break
    return rows


def load_local_json_banks(json_path: Path) -> list[dict[str, Any]]:
    """Load public/data/blood_banks.json into the same row shape as Supabase."""
    payload = json.loads(json_path.read_text(encoding="utf-8"))
    out: list[dict[str, Any]] = []
    for r in payload.get("bloodBanks", []):
        out.append({
            "id": r.get("id"),
            "name": r.get("name"),
            "state": r.get("state"),
            "district": r.get("district"),
            "city": r.get("city"),
            "address": r.get("address"),
            "phone": r.get("contactNo") or r.get("mobile") or "",
            "email": r.get("email") or "",
            "latitude": r.get("lat"),
            "longitude": r.get("lng"),
        })
    return out


def prepare_db_record(row: dict[str, Any]) -> dict[str, Any]:
    """Precompute normalized matching fields for one database row."""
    addr = str(row.get("address") or "")
    return {
        "raw": row,
        "name_raw": str(row.get("name") or "").strip(),
        "name_norm": norm_text(row.get("name") or ""),
        "state_norm": canonical_state_key(row.get("state") or ""),
        "district_norm": norm_text(row.get("district") or ""),
        "addr_tokens": norm_address_tokens(f"{addr} {row.get('city') or ''} {row.get('district') or ''}"),
        "phones": extract_phone_candidates(row.get("phone") or ""),
        "email_norm": norm_email(row.get("email") or ""),
        "lat": _to_float(row.get("latitude")),
        "lng": _to_float(row.get("longitude")),
    }


def _to_float(val: Any) -> float | None:
    try:
        f = float(val)
        return None if (math.isnan(f) or f == 0.0) else f
    except (TypeError, ValueError):
        return None


def _within_500m(lat1: float | None, lng1: float | None, lat2: float | None, lng2: float | None) -> bool:
    if None in (lat1, lng1, lat2, lng2):
        return False
    return abs(lat1 - lat2) <= 0.005 and abs(lng1 - lng2) <= 0.005


def score_eraktkosh_vs_db(ext: dict[str, Any], db_candidates: list[dict[str, Any]]) -> dict[str, Any]:
    """Score one e-RaktKosh facility against same-state DB records using multi-signal matching."""
    ext_name_norm = ext["name_norm"]
    ext_phones = ext["phones"]
    ext_email = ext["email_norm"]
    ext_addr_tokens = ext["addr_tokens"]
    ext_lat, ext_lng = ext["lat"], ext["lng"]

    if not db_candidates:
        return {"matched": False, "status": "no-candidate-in-state", "score": 0.0, "best_db_name": ""}

    details: list[tuple[dict[str, Any], dict[str, Any]]] = []
    high_name_count = 0
    for db in db_candidates:
        name_sim = jaro_winkler(ext_name_norm, db["name_norm"]) if ext_name_norm and db["name_norm"] else 0.0
        phone_hit = bool(ext_phones & db["phones"])
        email_hit = bool(ext_email) and bool(db["email_norm"]) and ext_email == db["email_norm"]
        if ext_addr_tokens and db["addr_tokens"]:
            addr_overlap = len(ext_addr_tokens & db["addr_tokens"]) / len(ext_addr_tokens | db["addr_tokens"])
        else:
            addr_overlap = 0.0
        geo_near = _within_500m(ext_lat, ext_lng, db["lat"], db["lng"])

        is_prefix_match = (
            bool(ext_name_norm)
            and bool(db["name_norm"])
            and len(ext_name_norm) >= 12
            and len(db["name_norm"]) >= 12
            and (
                db["name_norm"].startswith(ext_name_norm + " ")
                or ext_name_norm.startswith(db["name_norm"] + " ")
            )
        )
        effective_sim = max(name_sim, 0.96 if is_prefix_match else 0.0)

        score = (PHONE_WEIGHT if phone_hit else 0.0) + (EMAIL_WEIGHT if email_hit else 0.0)
        score += NAME_WEIGHT * effective_sim + ADDRESS_WEIGHT * addr_overlap
        if effective_sim >= THRESHOLD_NAME_UNIQUE:
            high_name_count += 1
        details.append((db, {
            "score": score,
            "name_sim": effective_sim,
            "is_prefix_match": is_prefix_match,
            "phone_hit": phone_hit,
            "email_hit": email_hit,
            "addr_overlap": addr_overlap,
            "geo_near": geo_near,
        }))

    best_status = "unmatched"
    best_score = -1.0
    best_db_name = ""

    for db, d in details:
        name_sim = d["name_sim"]
        is_unique = high_name_count == 1 and name_sim >= THRESHOLD_NAME_UNIQUE
        matched = False
        status = "possible-match-not-applied"

        if d["phone_hit"] and name_sim >= THRESHOLD_PHONE_NAME:
            matched, status = True, "verified-phone+name"
        elif d["phone_hit"] and (d["geo_near"] or d["addr_overlap"] >= 0.35 or name_sim >= 0.72):
            matched, status = True, "verified-phone+geo_or_addr"
        elif d["email_hit"] and name_sim >= THRESHOLD_EMAIL_NAME:
            matched, status = True, "verified-email+name"
        elif d["is_prefix_match"] and (d["addr_overlap"] >= 0.12 or d["geo_near"] or len(ext_name_norm.split()) >= 3):
            matched, status = True, "verified-name_prefix"
        elif name_sim >= THRESHOLD_NAME_HIGH and (
            d["addr_overlap"] >= THRESHOLD_ADDRESS_HIGH
            or d["geo_near"]
            or (is_unique and name_sim >= THRESHOLD_NAME_UNIQUE)
        ):
            matched, status = True, "verified-name+address_or_geo"

        if matched:
            if not best_status.startswith("verified") or d["score"] > best_score:
                best_status, best_score, best_db_name = status, d["score"], db["name_raw"]
        elif not best_status.startswith("verified") and d["score"] > best_score:
            best_status, best_score, best_db_name = status, d["score"], db["name_raw"]

    return {
        "matched": best_status.startswith("verified"),
        "status": best_status,
        "score": round(max(best_score, 0.0), 2),
        "best_db_name": best_db_name,
    }


def fetch_state_bundle(state_name: str, state_code: str) -> dict[str, Any]:
    """Fetch both open e-RaktKosh directory & availability endpoints for one state."""
    dir_rows = fetch_json(f"{DIRECTORY_API}?stateCode={state_code}&districtCode=-1")
    avail_rows = fetch_json(f"{AVAILABILITY_API}?stateCode={state_code}")
    return {
        "state": state_name,
        "state_code": state_code,
        "directory_rows": dir_rows,
        "availability_rows": avail_rows,
    }


def merge_state_facilities(bundle: dict[str, Any]) -> list[dict[str, Any]]:
    """Combine Blood Center Directory rows with availability-only rows per state."""
    avail_names = {
        norm_text(r.get("hospitalname") or ""): True
        for r in bundle["availability_rows"]
        if (r.get("hospitalname") or "").strip()
    }
    seen_keys: set[str] = set()
    facilities: list[dict[str, Any]] = []

    for r in bundle["directory_rows"]:
        name = str(r.get("name") or "").strip()
        if not name:
            continue
        code = str(r.get("hospitalCode") or "").strip()
        addr = str(r.get("address") or "").strip()
        key = f"code:{code}" if code else f"name:{norm_text(name)}|{norm_text(addr[:40])}"
        if key in seen_keys:
            continue
        seen_keys.add(key)

        ftype = str(r.get("type") or "Blood Bank").strip() or "Blood Bank"
        facilities.append({
            "state": bundle["state"],
            "district": extract_district(addr),
            "hospital_code": code,
            "name": name,
            "name_norm": norm_text(name),
            "facility_type": ftype,
            "category": str(r.get("hospitalType") or "").strip(),
            "address": addr,
            "addr_tokens": norm_address_tokens(addr),
            "phone": str(r.get("phone") or "").strip(),
            "phones": extract_phone_candidates(r.get("phone") or ""),
            "email": str(r.get("email") or "").strip(),
            "email_norm": norm_email(r.get("email") or ""),
            "lat": _to_float(r.get("latitude")),
            "lng": _to_float(r.get("longitude")),
            "in_blood_availability": norm_text(name) in avail_names,
            "source_endpoint": "bloodbank/nearest",
        })

    # Include any facility reported by blood-availability that wasn't already in directory_rows
    dir_name_set = {f["name_norm"] for f in facilities}
    for r in bundle["availability_rows"]:
        name = str(r.get("hospitalname") or "").strip()
        if not name:
            continue
        n_norm = norm_text(name)
        if n_norm in dir_name_set:
            continue
        addr = str(r.get("hospitaladd") or "").strip()
        contact = str(r.get("hospitalcontact") or "")
        facilities.append({
            "state": bundle["state"],
            "district": extract_district(addr),
            "hospital_code": "",
            "name": name,
            "name_norm": n_norm,
            "facility_type": str(r.get("type") or "Blood Bank").strip() or "Blood Bank",
            "category": str(r.get("hospitalType") or "").strip(),
            "address": addr,
            "addr_tokens": norm_address_tokens(addr),
            "phone": contact,
            "phones": extract_phone_candidates(contact),
            "email": "",
            "email_norm": "",
            "lat": None,
            "lng": None,
            "in_blood_availability": True,
            "source_endpoint": "blood-availability",
        })

    return facilities


def run_audit(use_local_json: bool = False, out_dir: Path = PROJECT_ROOT / "reports") -> int:
    env = load_env(PROJECT_ROOT)
    if use_local_json:
        raw_db = load_local_json_banks(PROJECT_ROOT / "public" / "data" / "blood_banks.json")
        db_source = "public/data/blood_banks.json"
    else:
        url = env.get("VITE_SUPABASE_URL") or env.get("SUPABASE_URL")
        key = env.get("VITE_SUPABASE_ANON_KEY") or env.get("SUPABASE_KEY")
        if not url or not key:
            print("ERROR: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY missing in .env", file=sys.stderr)
            return 1
        raw_db = load_supabase_banks(url, key)
        db_source = "supabase:public.blood_banks"

    db_by_state: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in raw_db:
        rec = prepare_db_record(row)
        if rec["state_norm"]:
            db_by_state[rec["state_norm"]].append(rec)

    print(f"Loaded {len(raw_db):,} DB records from {db_source} across {len(db_by_state)} state keys.")
    print("Querying official e-RaktKosh endpoints across 36 States/UTs...")

    bundles: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(fetch_state_bundle, s, c) for s, c in OFFICIAL_36_STATES]
        for fut in futures:
            bundles.append(fut.result())

    state_reports: list[dict[str, Any]] = []
    missing_rows: list[dict[str, Any]] = []

    totals = defaultdict(int)
    for bundle in bundles:
        st_name = bundle["state"]
        st_norm = canonical_state_key(st_name)
        db_candidates = db_by_state.get(st_norm, [])
        facilities = merge_state_facilities(bundle)

        matched_cnt = 0
        missing_bb = 0
        missing_bsu = 0

        for fac in facilities:
            res = score_eraktkosh_vs_db(fac, db_candidates)
            if res["matched"]:
                matched_cnt += 1
                continue

            is_bsu = "bsu" in fac["facility_type"].lower() or fac["name"].lower().endswith(" bsu")
            if is_bsu:
                missing_bsu += 1
            else:
                missing_bb += 1

            missing_rows.append({
                "state": st_name,
                "district": fac["district"],
                "hospital_code": fac["hospital_code"],
                "name": fac["name"],
                "facility_type": "BSU" if is_bsu else fac["facility_type"],
                "category": fac["category"],
                "address": fac["address"],
                "phone": fac["phone"],
                "email": fac["email"],
                "latitude": fac["lat"] or "",
                "longitude": fac["lng"] or "",
                "in_blood_availability": fac["in_blood_availability"],
                "source_endpoint": fac["source_endpoint"],
                "match_status": res["status"],
                "best_db_score": res["score"],
                "best_db_name": res["best_db_name"],
            })

        dir_total = len(bundle["directory_rows"])
        avail_total = len(bundle["availability_rows"])
        state_reports.append({
            "state": st_name,
            "state_code": bundle["state_code"],
            "eraktkosh_directory_count": dir_total,
            "eraktkosh_availability_count": avail_total,
            "eraktkosh_union_count": len(facilities),
            "db_count": len(db_candidates),
            "matched_count": matched_cnt,
            "missing_licensed_blood_banks": missing_bb,
            "missing_bsu_units": missing_bsu,
            "missing_total": missing_bb + missing_bsu,
        })

        totals["dir"] += dir_total
        totals["avail"] += avail_total
        totals["union"] += len(facilities)
        totals["db"] += len(db_candidates)
        totals["matched"] += matched_cnt
        totals["missing_bb"] += missing_bb
        totals["missing_bsu"] += missing_bsu

    out_dir.mkdir(parents=True, exist_ok=True)
    summary_path = out_dir / "eraktkosh_audit_summary.json"
    csv_path = out_dir / "eraktkosh_missing_banks.csv"

    summary_payload = {
        "generated_at": datetime.now(tz=timezone.utc).isoformat(timespec="seconds"),
        "db_source": db_source,
        "totals": {
            "db_blood_banks": len(raw_db),
            "eraktkosh_directory_total": totals["dir"],
            "eraktkosh_availability_total": totals["avail"],
            "eraktkosh_unique_union": totals["union"],
            "matched_in_db": totals["matched"],
            "missing_licensed_blood_banks": totals["missing_bb"],
            "missing_bsu_units": totals["missing_bsu"],
            "missing_total": totals["missing_bb"] + totals["missing_bsu"],
        },
        "states": state_reports,
    }
    summary_path.write_text(json.dumps(summary_payload, indent=2), encoding="utf-8")

    csv_fields = [
        "state", "district", "hospital_code", "name", "facility_type", "category",
        "address", "phone", "email", "latitude", "longitude",
        "in_blood_availability", "source_endpoint",
        "match_status", "best_db_score", "best_db_name",
    ]
    with csv_path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(fh, fieldnames=csv_fields)
        writer.writeheader()
        writer.writerows(missing_rows)

    print("\nState-by-State Coverage (e-RaktKosh Directory & Availability vs DB):")
    print(f"{'State/UT':42s} {'Dir':>5s} {'Avail':>5s} {'DB':>5s} {'Match':>5s} {'MissBB':>6s} {'MissBSU':>7s}")
    for s in state_reports:
        print(
            f"{s['state']:42s} {s['eraktkosh_directory_count']:5d} "
            f"{s['eraktkosh_availability_count']:5d} {s['db_count']:5d} "
            f"{s['matched_count']:5d} {s['missing_licensed_blood_banks']:6d} "
            f"{s['missing_bsu_units']:7d}",
        )
    print("-" * 82)
    print(
        f"{'TOTAL (36 States/UTs)':42s} {totals['dir']:5d} {totals['avail']:5d} "
        f"{len(raw_db):5d} {totals['matched']:5d} {totals['missing_bb']:6d} {totals['missing_bsu']:7d}",
    )
    print(f"\nWrote summary: {summary_path}")
    print(f"Wrote missing CSV: {csv_path} ({len(missing_rows):,} rows)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Audit e-RaktKosh blood bank coverage against Life-Link DB.")
    parser.add_argument("--local-json", action="store_true", help="Compare against public/data/blood_banks.json instead of live Supabase.")
    parser.add_argument("--out-dir", default=str(PROJECT_ROOT / "reports"), help="Output directory for JSON summary and CSV.")
    args = parser.parse_args()
    return run_audit(use_local_json=args.local_json, out_dir=Path(args.out_dir))


if __name__ == "__main__":
    sys.exit(main())
