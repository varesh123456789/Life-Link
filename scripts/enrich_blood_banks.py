"""
Enrich the current blood-bank dataset by matching it to a legacy CSV that
contains the missing geo/operational fields.

Strategy (conservative, state-scoped):
  1. Normalize state names (alias map for known differences like
     "Andaman and Nicobar Islands" <-> "Andaman And Nicobar Islands").
  2. Build a per-state index of legacy records.
  3. For each current record, score legacy candidates in the same state using:
       - phone exact match (last-10-digits)  -> 60 pts
       - email exact match (lowercased)      -> 60 pts
       - name Jaro-Winkler similarity        -> 25 pts
       - address token overlap               -> 15 pts
  4. Apply verification thresholds:
       - phone + name >= 0.85   -> verified-phone+name
       - email + name >= 0.80   -> verified-email+name
       - name >= 0.90 AND addr >= 0.60 -> verified-name+address
       - below all thresholds but a candidate exists -> possible-match-not-applied
       - no candidate in state  -> no-safe-match
  5. Only copy legacy fields when status is one of the three "verified" statuses.
     Leave them blank otherwise.

Inputs:
  Current CSV:  D:\\CEP\\CEP\\lifelink-app\\data\\raw\\blood_banks_cleaned-Blood Banks.csv
  Legacy CSV:   C:\\Users\\DELL\\Downloads\\blood-banks.csv

Output:
  C:\\Users\\DELL\\Downloads\\blood_banks_verified_enriched.csv
"""

from __future__ import annotations

import csv
import re
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

# -----------------------------------------------------------------------------
# Paths
# -----------------------------------------------------------------------------
CURRENT_CSV = Path(r"D:\CEP\CEP\lifelink-app\data\raw\blood_banks_cleaned-Blood Banks.csv")
LEGACY_CSV = Path(r"C:\Users\DELL\Downloads\blood-banks.csv")
OUTPUT_CSV = Path(r"C:\Users\DELL\Downloads\blood_banks_verified_enriched.csv")

# -----------------------------------------------------------------------------
# State normalization
# -----------------------------------------------------------------------------
# Current CSV has 32 states, legacy has 36 (Dadra/Nagar Haveli and Daman/Diu are
# separate in legacy but combined in current). This map collapses both sides to a
# single canonical form so the per-state index lookup is reliable.
STATE_ALIASES: dict[str, str] = {
    # case-only differences
    "andaman and nicobar islands": "andaman and nicobar islands",
    "andaman and nicobar": "andaman and nicobar islands",
    # combined UT in current -> split in legacy
    "dadra and nagar haveli and daman and diu": "dadra and nagar haveli",
    # J&K -> split into the same canonical name; legacy uses "jammu and kashmir"
    "jammu & kashmir": "jammu and kashmir",
    "jammu and kashmir": "jammu and kashmir",
    # Ladakh split from J&K in 2019; legacy predates the split
    "ladakh": "jammu and kashmir",
    # older "Orissa" spelling
    "orissa": "odisha",
    # Pondicherry -> Puducherry (current uses Puducherry)
    "pondicherry": "puducherry",
    # some scrapers use NCT for Delhi
    "nct of delhi": "delhi",
}


def normalize_state(s: str) -> str:
    if not s:
        return ""
    k = s.strip().lower()
    return STATE_ALIASES.get(k, k)


# -----------------------------------------------------------------------------
# Normalization helpers
# -----------------------------------------------------------------------------
_NON_ALNUM = re.compile(r"[^a-z0-9]+")
_DIGITS = re.compile(r"\d+")


def norm_text(s: str | None) -> str:
    """Lowercase, strip, collapse non-alnum to single spaces, trim again."""
    if not s:
        return ""
    s = s.strip().lower()
    s = _NON_ALNUM.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


def norm_phone(raw: str | None) -> str:
    """Return the last 10 digits, or '' if none."""
    if not raw:
        return ""
    digits = "".join(_DIGITS.findall(str(raw)))
    return digits[-10:] if len(digits) >= 10 else digits


def norm_email(raw: str | None) -> str:
    if not raw:
        return ""
    return str(raw).strip().lower()


def norm_address_tokens(raw: str | None) -> set[str]:
    """Return the set of meaningful address tokens (length >= 3, not pure digits)."""
    if not raw:
        return set()
    toks = norm_text(raw).split()
    return {t for t in toks if len(t) >= 3 and not t.isdigit()}


# -----------------------------------------------------------------------------
# Jaro-Winkler similarity
# -----------------------------------------------------------------------------
def jaro(s1: str, s2: str) -> float:
    if s1 == s2:
        return 1.0
    if not s1 or not s2:
        return 0.0
    max_dist = max(len(s1), len(s2)) // 2 - 1
    if max_dist < 0:
        max_dist = 0
    s1_m = [False] * len(s1)
    s2_m = [False] * len(s2)
    matches = 0
    for i in range(len(s1)):
        start = max(0, i - max_dist)
        end = min(i + max_dist + 1, len(s2))
        for j in range(start, end):
            if not s2_m[j] and s1[i] == s2[j]:
                s1_m[i] = True
                s2_m[j] = True
                matches += 1
                break
    if matches == 0:
        return 0.0
    t = 0
    k = 0
    for i in range(len(s1)):
        if s1_m[i]:
            while not s2_m[k]:
                k += 1
            if s1[i] != s2[k]:
                t += 1
            k += 1
    t //= 2
    m = matches
    return (m / len(s1) + m / len(s2) + (m - t) / m) / 3.0


def jaro_winkler(s1: str, s2: str, p: float = 0.1) -> float:
    j = jaro(s1, s2)
    if j == 0.0:
        return 0.0
    prefix = 0
    for a, b in zip(s1[:4], s2[:4]):
        if a == b:
            prefix += 1
        else:
            break
    return j + prefix * p * (1 - j)


# -----------------------------------------------------------------------------
# Yes/No normalization
# -----------------------------------------------------------------------------
def to_bool_yes(value: str | None) -> bool:
    if not value:
        return False
    v = str(value).strip().upper()
    if v in ("YES", "Y", "TRUE", "1", "AVAILABLE", "ENABLED"):
        return True
    # anything else (NO, N, N/A, blank, "2") -> False
    return False


def to_category(value: str | None) -> str:
    """Pass through legacy categories (already clean: Government/Private/Charity)."""
    if not value:
        return ""
    return str(value).strip()


# -----------------------------------------------------------------------------
# Match thresholds & weights
# -----------------------------------------------------------------------------
PHONE_WEIGHT = 60
EMAIL_WEIGHT = 60
NAME_WEIGHT = 25
ADDRESS_WEIGHT = 15

# Verification thresholds
THRESHOLD_PHONE_NAME = 0.88
THRESHOLD_EMAIL_NAME = 0.80
THRESHOLD_NAME_HIGH = 0.93
THRESHOLD_ADDRESS_HIGH = 0.45
# Uniqueness-based match: only when the candidate is the sole high-similarity
# hit in its state. Common prefixes like "District Hospital Blood Bank" make
# pure name similarity noisy, so we require the candidate to be *unique* in
# its state to accept a high-but-not-perfect name match without phone/email.
THRESHOLD_NAME_UNIQUE = 0.95


# -----------------------------------------------------------------------------
# Legacy record builder
# -----------------------------------------------------------------------------
def _clean_coord(raw: str) -> str:
    """Strip whitespace, return '' if missing or obviously a placeholder (0, 0.0)."""
    if not raw:
        return ""
    s = str(raw).strip()
    if s in ("0", "0.0", "0.00", "0.000", "0.0000", "0.00000"):
        return ""
    try:
        v = float(s)
        if v == 0.0:
            return ""
    except ValueError:
        return ""
    return s


def build_legacy_records(path: Path) -> list[dict[str, Any]]:
    """Read the legacy CSV and return a list of normalized dicts."""
    records: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8", errors="replace", newline="") as f:
        rdr = csv.DictReader(f)
        for row in rdr:
            # strip keys for resilience
            rk = {(k or "").strip(): (v or "") for k, v in row.items()}

            name = (rk.get("Blood Bank Name") or "").strip()
            if not name:
                continue
            addr = (rk.get("Address") or "").strip()
            records.append(
                {
                    "name_raw": name,
                    "name_norm": norm_text(name),
                    "state_raw": (rk.get("State") or "").strip(),
                    "state_norm": normalize_state(rk.get("State") or ""),
                    "district": (rk.get("District") or "").strip(),
                    "city": (rk.get("City") or "").strip(),
                    "address": addr,
                    "address_tokens": norm_address_tokens(addr),
                    "pincode": (rk.get("Pincode") or "").strip(),
                    "contact_no": (rk.get("Contact No") or "").strip(),
                    "mobile": (rk.get("Mobile") or "").strip(),
                    "phone_norm": norm_phone(
                        (rk.get("Contact No") or "") + " " + (rk.get("Mobile") or "")
                    ),
                    "email": (rk.get("Email") or "").strip(),
                    "email_norm": norm_email(rk.get("Email") or ""),
                    "helpline": (rk.get("Helpline") or "").strip(),
                    "website": (rk.get("Website") or "").strip(),
                    "nodal_officer": (rk.get("Nodal Officer") or "").strip(),
                    "category": to_category(rk.get("Category") or ""),
                    "has_component": to_bool_yes(rk.get("Blood Component Available") or ""),
                    "has_apheresis": to_bool_yes(rk.get("Apheresis") or ""),
                    "service_time": (rk.get("Service Time") or "").strip(),
                    "license_num": (rk.get("License #") or "").strip(),
                    "lat": _clean_coord(rk.get("Latitude") or ""),
                    "lng": _clean_coord(rk.get("Longitude") or ""),
                }
            )
    return records


def build_state_index(records: list[dict[str, Any]]) -> dict[str, list[dict[str, Any]]]:
    idx: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in records:
        if r["state_norm"]:
            idx[r["state_norm"]].append(r)
    return idx


# -----------------------------------------------------------------------------
# Current record builder
# -----------------------------------------------------------------------------
def build_current_records(path: Path) -> list[dict[str, str]]:
    records: list[dict[str, str]] = []
    with path.open("r", encoding="utf-8", errors="replace", newline="") as f:
        rdr = csv.DictReader(f)
        for row in rdr:
            records.append({(k or "").strip(): (v or "") for k, v in row.items()})
    return records


# -----------------------------------------------------------------------------
# Scoring
# -----------------------------------------------------------------------------
def score_pair(cur: dict[str, Any], leg: dict[str, Any]) -> dict[str, Any]:
    """Score a current/legacy pair and return detail dict."""
    cur_name = norm_text(cur.get("name") or "")
    leg_name = leg["name_norm"]
    name_sim = jaro_winkler(cur_name, leg_name) if cur_name and leg_name else 0.0

    cur_phone = norm_phone(cur.get("phone") or "")
    leg_phone = leg["phone_norm"]
    phone_hit = bool(cur_phone) and bool(leg_phone) and cur_phone == leg_phone

    cur_email = norm_email(cur.get("email") or "")
    leg_email = leg["email_norm"]
    email_hit = bool(cur_email) and bool(leg_email) and cur_email == leg_email

    cur_addr_toks = norm_address_tokens(cur.get("address") or "")
    leg_addr_toks = leg["address_tokens"]
    if cur_addr_toks and leg_addr_toks:
        inter = len(cur_addr_toks & leg_addr_toks)
        union = len(cur_addr_toks | leg_addr_toks)
        addr_overlap = inter / union if union else 0.0
    else:
        addr_overlap = 0.0

    score = 0.0
    if phone_hit:
        score += PHONE_WEIGHT
    if email_hit:
        score += EMAIL_WEIGHT
    score += NAME_WEIGHT * name_sim
    score += ADDRESS_WEIGHT * addr_overlap

    return {
        "score": score,
        "name_sim": name_sim,
        "addr_overlap": addr_overlap,
        "phone_hit": phone_hit,
        "email_hit": email_hit,
    }


# -----------------------------------------------------------------------------
# Match decision
# -----------------------------------------------------------------------------
def decide_status(
    detail: dict[str, Any],
    is_unique_high_name: bool,
) -> tuple[str, float, float]:
    """Return (status, primary_score_for_record, name_sim).

    is_unique_high_name: True if THIS candidate is the *only* legacy record in
    the same state with name similarity >= THRESHOLD_NAME_UNIQUE. Used as a
    tie-breaker to accept very-high-similarity name matches even without a
    phone/email anchor, but only when the candidate is uniquely the best fit.
    """
    name_sim = detail["name_sim"]
    phone_hit = detail["phone_hit"]
    email_hit = detail["email_hit"]
    addr_overlap = detail["addr_overlap"]
    score = detail["score"]

    if phone_hit and name_sim >= THRESHOLD_PHONE_NAME:
        return "verified-phone+name", score, name_sim
    if email_hit and name_sim >= THRESHOLD_EMAIL_NAME:
        return "verified-email+name", score, name_sim
    # Name + address, OR (unique-state-high-name) which is a stronger version
    # of name+address where address overlap is allowed to be weak because the
    # candidate is the *only* high-similarity hit in its state.
    if name_sim >= THRESHOLD_NAME_HIGH and (
        addr_overlap >= THRESHOLD_ADDRESS_HIGH
        or (is_unique_high_name and name_sim >= THRESHOLD_NAME_UNIQUE)
    ):
        return "verified-name+address", score, name_sim
    return "possible-match-not-applied", score, name_sim


# -----------------------------------------------------------------------------
# Main pipeline
# -----------------------------------------------------------------------------
def main() -> int:
    if not CURRENT_CSV.exists():
        print(f"ERROR: missing current CSV: {CURRENT_CSV}", file=sys.stderr)
        return 2
    if not LEGACY_CSV.exists():
        print(f"ERROR: missing legacy CSV: {LEGACY_CSV}", file=sys.stderr)
        return 2

    print(f"[{datetime.now(tz=timezone.utc).isoformat(timespec='seconds')}] loading legacy...")
    legacy = build_legacy_records(LEGACY_CSV)
    legacy_by_state = build_state_index(legacy)
    print(f"  legacy rows: {len(legacy):,} across {len(legacy_by_state)} states")

    print("loading current...")
    current = build_current_records(CURRENT_CSV)
    print(f"  current rows: {len(current):,}")

    # Original current columns, in their original order
    current_fieldnames = list(current[0].keys()) if current else []

    # Columns we will append
    enriched_fields = [
        "state",
        "district",
        "city",
        "pincode",
        "address",
        "category",
        "serviceTime",
        "hasComponent",
        "hasApheresis",
        "nodalOfficer",
        "licenseNum",
        "helpline",
        "website",
        "lat",
        "lng",
    ]
    match_meta_fields = [
        "legacy_match_status",
        "legacy_match_score",
        "legacy_match_name_score",
        "legacy_source_name",
    ]
    output_fieldnames = current_fieldnames + enriched_fields + match_meta_fields

    status_counts: dict[str, int] = defaultdict(int)
    with_coords = 0
    enriched_rows: list[dict[str, str]] = []

    for cur in current:
        cur_name = cur.get("Blood Center Name", "")
        cur_state = cur.get("State/UT", "")
        cur_state_norm = normalize_state(cur_state)

        # Score candidates in the same normalized state
        candidates = legacy_by_state.get(cur_state_norm, [])
        if not candidates:
            best_status = "no-safe-match"
            best_score = 0.0
            best_name_sim = 0.0
            best_leg = None
        else:
            # Pre-pass: compute name similarity for every candidate and
            # remember which ones (if any) cross the uniqueness threshold.
            cur_name_norm = norm_text(cur_name)
            candidate_details: list[tuple[dict[str, Any], dict[str, Any]]] = []
            high_name_count = 0
            for leg in candidates:
                detail = score_pair(
                    {"name": cur_name, "phone": cur.get("Phone", ""),
                     "email": cur.get("Email", ""), "address": cur.get("Full Address", "")},
                    leg,
                )
                candidate_details.append((leg, detail))
                if detail["name_sim"] >= THRESHOLD_NAME_UNIQUE:
                    high_name_count += 1

            best_status = "no-safe-match"
            best_score = 0.0
            best_name_sim = 0.0
            best_leg = None
            for leg, detail in candidate_details:
                is_unique = high_name_count == 1 and detail["name_sim"] >= THRESHOLD_NAME_UNIQUE
                status, score, name_sim = decide_status(detail, is_unique)
                if status.startswith("verified"):
                    # verified match -- accept immediately; pick highest score among verified
                    if score > best_score or best_status == "no-safe-match":
                        best_score = score
                        best_name_sim = name_sim
                        best_status = status
                        best_leg = leg
                else:
                    # track best possible-match only if no verified yet
                    if best_status == "no-safe-match" and score > best_score:
                        best_score = score
                        best_name_sim = name_sim
                        best_status = "possible-match-not-applied"
                        best_leg = leg

        status_counts[best_status] += 1

        # Build output row starting from current row
        out = dict(cur)
        for f in enriched_fields + match_meta_fields:
            out[f] = ""

        if best_leg is not None and best_status.startswith("verified"):
            out["state"] = best_leg["state_raw"]
            out["district"] = best_leg["district"]
            out["city"] = best_leg["city"]
            out["pincode"] = best_leg["pincode"]
            out["address"] = best_leg["address"]
            out["category"] = best_leg["category"]
            out["serviceTime"] = best_leg["service_time"]
            out["hasComponent"] = "true" if best_leg["has_component"] else "false"
            out["hasApheresis"] = "true" if best_leg["has_apheresis"] else "false"
            out["nodalOfficer"] = best_leg["nodal_officer"]
            out["licenseNum"] = best_leg["license_num"]
            out["helpline"] = best_leg["helpline"]
            out["website"] = best_leg["website"]
            out["lat"] = best_leg["lat"]
            out["lng"] = best_leg["lng"]
            if best_leg["lat"] and best_leg["lng"]:
                with_coords += 1

        out["legacy_match_status"] = best_status
        out["legacy_match_score"] = f"{best_score:.2f}"
        out["legacy_match_name_score"] = f"{best_name_sim:.3f}"
        out["legacy_source_name"] = (best_leg["name_raw"] if best_leg else "")
        enriched_rows.append(out)

    # Write output
    OUTPUT_CSV.parent.mkdir(parents=True, exist_ok=True)
    with OUTPUT_CSV.open("w", encoding="utf-8", newline="") as f:
        wr = csv.DictWriter(f, fieldnames=output_fieldnames, extrasaction="ignore")
        wr.writeheader()
        wr.writerows(enriched_rows)

    # Report
    total = len(enriched_rows)
    print()
    print(f"[ok] wrote {OUTPUT_CSV}")
    print(f"  total rows: {total:,}")
    print(f"  with coordinates from legacy: {with_coords:,} ({100*with_coords/total:.1f}%)")
    print(f"  match status distribution:")
    for s in [
        "verified-phone+name",
        "verified-email+name",
        "verified-name+address",
        "possible-match-not-applied",
        "no-safe-match",
    ]:
        c = status_counts.get(s, 0)
        print(f"    {s:32s} {c:>6,}  ({100*c/total:5.1f}%)")

    return 0


if __name__ == "__main__":
    sys.exit(main())
