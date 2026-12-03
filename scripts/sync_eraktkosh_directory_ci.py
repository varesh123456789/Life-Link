"""
e-RaktKosh Directory Auto-Sync (CI / Scheduled Connector Step)
==============================================================
Discovers newly added Blood Banks and BSUs from official e-RaktKosh across
all 36 Indian States/UTs (`/eraktkosh/bloodbank/nearest` + `/eraktkosh/blood-availability`)
and upserts genuinely missing facilities into Supabase `public.blood_banks` before
`promote_staging_buffer()` rebuilds `stock_bank_mapping`.

Requires `SUPABASE_SERVICE_ROLE_KEY` when modifying production (skipped cleanly
with read-only check when `--dry-run` is passed).

Usage:
  python scripts/sync_eraktkosh_directory_ci.py [--dry-run]
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

import requests

SCRIPTS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPTS_DIR.parent
sys.path.insert(0, str(SCRIPTS_DIR))

from audit_eraktkosh_coverage import (  # noqa: E402
    OFFICIAL_36_STATES,
    canonical_state_key,
    fetch_state_bundle,
    load_supabase_banks,
    merge_state_facilities,
    prepare_db_record,
    score_eraktkosh_vs_db,
)
from generate_missing_banks_migration import (  # noqa: E402
    clean_phone_and_email,
    is_confirmed_rebrand_duplicate,
    parse_city_district_pincode,
)
from import_staging import get_service_role_credentials, load_env  # noqa: E402
from scrape_national_stock import make_bank_id  # noqa: E402


def collect_new_facilities(
    db_rows: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Fetch e-RaktKosh across 36 States/UTs and return genuinely new facility rows."""
    db_prepared_by_state: dict[str, list[dict[str, Any]]] = defaultdict(list)
    db_raw_by_state: dict[str, list[dict[str, Any]]] = defaultdict(list)
    seen_source_ids: set[str] = set()

    for row in db_rows:
        src_id = str(row.get("source_id") or "").strip()
        if src_id:
            seen_source_ids.add(src_id)
        st_key = canonical_state_key(row.get("state"))
        if st_key:
            db_prepared_by_state[st_key].append(prepare_db_record(row))
            db_raw_by_state[st_key].append(row)

    bundles: list[dict[str, Any]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(fetch_state_bundle, st, code) for st, code in OFFICIAL_36_STATES]
        for fut in futures:
            bundles.append(fut.result())

    new_records: list[dict[str, Any]] = []
    for bundle in bundles:
        st_name = bundle["state"]
        st_key = canonical_state_key(st_name)
        db_candidates = db_prepared_by_state.get(st_key, [])
        for fac in merge_state_facilities(bundle):
            match_res = score_eraktkosh_vs_db(fac, db_candidates)
            if match_res["matched"]:
                continue

            dup_check_row = {
                "state": st_name,
                "district": fac["district"],
                "name": fac["name"],
                "address": fac["address"],
                "phone": fac["phone"],
            }
            if is_confirmed_rebrand_duplicate(dup_check_row, db_raw_by_state):
                continue

            addr = (fac["address"] or "").strip() or st_name
            city, district, pincode = parse_city_district_pincode(addr, fac["district"], st_name)
            phone, email = clean_phone_and_email(fac["phone"], fac["email"])
            lat, lng = fac["lat"], fac["lng"]
            if lat is not None and lng is not None and (lat == 0.0 or lng == 0.0):
                lat, lng = None, None

            src_id = make_bank_id(st_name, fac["name"], addr)
            if src_id in seen_source_ids:
                hcode = (fac["hospital_code"] or "").strip()
                src_id = f"eraktkosh_{hcode}" if hcode else make_bank_id(st_name, f"{fac['name']}|{city}", addr)
            seen_source_ids.add(src_id)

            ftype = (fac["facility_type"] or "Blood Bank").strip() or "Blood Bank"
            is_bsu = ftype.upper() == "BSU" or fac["name"].lower().endswith(" bsu")
            new_records.append({
                "source_id": src_id,
                "name": fac["name"],
                "state": st_name,
                "district": district or None,
                "city": city or None,
                "address": addr,
                "pincode": pincode,
                "phone": phone,
                "email": email,
                "category": (fac["category"] or "").strip() or None,
                "facility_type": "BSU" if is_bsu else ftype,
                "verified": True,
                "component_enabled": False if is_bsu else True,
                "latitude": lat,
                "longitude": lng,
                "source": "eraktkosh_daily_ci_sync",
            })

    return new_records


def upsert_blood_banks(
    supabase_url: str,
    service_role_key: str,
    records: list[dict[str, Any]],
    batch_size: int = 200,
) -> int:
    """Insert missing facilities idempotently on `source_id` via Supabase PostgREST."""
    if not records:
        return 0
    url = f"{supabase_url.rstrip('/')}/rest/v1/blood_banks?on_conflict=source_id"
    headers = {
        "apikey": service_role_key,
        "Authorization": f"Bearer {service_role_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=ignore-duplicates,return=minimal",
    }
    inserted = 0
    for start in range(0, len(records), batch_size):
        batch = records[start : start + batch_size]
        resp = requests.post(url, headers=headers, data=json.dumps(batch), timeout=60)
        if resp.status_code not in (200, 201, 204):
            raise RuntimeError(f"blood_banks upsert failed ({resp.status_code}): {resp.text[:300]}")
        inserted += len(batch)
    return inserted


def sync_directory(dry_run: bool = False) -> dict[str, int]:
    """Compare e-RaktKosh against live Supabase `blood_banks` and upsert missing entries."""
    env = load_env(PROJECT_ROOT)
    url, service_key = get_service_role_credentials(PROJECT_ROOT, dry_run=dry_run)
    read_key = env.get("VITE_SUPABASE_ANON_KEY") or env.get("SUPABASE_KEY") or service_key
    db_rows = load_supabase_banks(url, read_key)
    print(f"  Loaded {len(db_rows):,} existing public.blood_banks records.")

    new_records = collect_new_facilities(db_rows)
    print(f"  Discovered {len(new_records):,} new e-RaktKosh facilities to sync.")

    if dry_run or not new_records:
        if dry_run and new_records:
            print(f"  [DRY-RUN] Would upsert {len(new_records):,} new facilities into public.blood_banks.")
        return {"existing_banks": len(db_rows), "new_facilities_found": len(new_records), "upserted": 0}

    upserted = upsert_blood_banks(url, service_key, new_records)
    print(f"  Upserted {upserted:,} new e-RaktKosh facilities into public.blood_banks.")
    return {"existing_banks": len(db_rows), "new_facilities_found": len(new_records), "upserted": upserted}


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync new e-RaktKosh blood banks/BSUs into public.blood_banks.")
    parser.add_argument("--dry-run", action="store_true", help="Inspect delta without writing to Supabase.")
    args = parser.parse_args()
    sync_directory(dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
