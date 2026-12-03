"""
Generate Missing e-RaktKosh Blood Banks Migration
===================================================
Reads `reports/eraktkosh_missing_banks.csv` (from `audit_eraktkosh_coverage.py`),
filters strictly to licensed Blood Banks (`facility_type != "BSU"`), excludes
confirmed rebrand/duplicate pairs already present in Supabase `public.blood_banks`,
cleans metadata (phone, email, pincode, city, district, coords), and generates:

  supabase/migrations/202611280001_sync_missing_eraktkosh_blood_banks.sql

The generated migration is idempotent (`ON CONFLICT (source_id) DO NOTHING`),
backfills missing `city` / `district` values on existing rows, and rebuilds
`public.stock_bank_mapping` with bijective safety invariants so newly added
facilities link to live `blood_stock_import_staging` rows.

Usage:
  python scripts/generate_missing_banks_migration.py
"""

from __future__ import annotations

import argparse
import csv
import re
import sys
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = SCRIPTS_DIR.parent
sys.path.insert(0, str(SCRIPTS_DIR))

from audit_eraktkosh_coverage import (  # noqa: E402
    canonical_state_key,
    extract_district,
    extract_phone_candidates,
    load_supabase_banks,
)
from enrich_blood_banks import jaro_winkler, norm_address_tokens, norm_text  # noqa: E402
from import_staging import load_env  # noqa: E402
from scrape_national_stock import make_bank_id, parse_contact  # noqa: E402

MISSING_CSV = PROJECT_ROOT / "reports" / "eraktkosh_missing_banks.csv"
OUTPUT_SQL = PROJECT_ROOT / "supabase" / "migrations" / "202611280001_sync_missing_eraktkosh_blood_banks.sql"

_PIN_RE = re.compile(r"(?<!\d)([1-9]\d{5})(?!\d)")
_DIST_TAIL_RE = re.compile(r"(?:^|,?\s*)\bdist(?:rict)?\.?\s+[^,]+$", re.I)
_JUNK_CITY_RE = re.compile(
    r"^(?:-|na|n/a|nil|india|road|rd|floor|flr|ward|block|sector|near|opp|opposite|behind|beside)$"
    r"|^\d+$|\b(?:hospital|college|complex|building|bldg|tower|colony|bazaar|premises|blood\s+(?:bank|cent(?:er|re)))\b",
    re.I,
)
_CITY_UT_FALLBACKS = {"Chandigarh", "Delhi", "Lakshadweep", "Puducherry"}


def sql_literal(val: Any) -> str:
    """Safely escape a Python value as a PostgreSQL SQL literal."""
    if val is None or val == "":
        return "NULL"
    if isinstance(val, bool):
        return "TRUE" if val else "FALSE"
    if isinstance(val, (int, float)):
        return str(val)
    text = str(val).replace("'", "''")
    return f"'{text}'"


def clean_phone_and_email(raw_phone: str, raw_email: str) -> tuple[str | None, str | None]:
    """Normalize phone/email even when e-RaktKosh placed 'Phone: ..., Email: ...' in phone."""
    parsed_ph, parsed_em = parse_contact(raw_phone or "")
    phone = (parsed_ph or raw_phone or "").strip()
    if phone in {"0", "-", "NA", "N/A"} or "email:" in phone.lower():
        phone = parsed_ph.strip()
    email = (raw_email or parsed_em or "").strip().lower()
    if email in {"-", "na", "n/a", "null"} or "@" not in email:
        email = ""
    return (phone or None, email or None)


def parse_city_district_pincode(address: str, csv_district: str, state: str) -> tuple[str, str, str | None]:
    """Extract clean (city, district, pincode) from an e-RaktKosh facility record."""
    addr = (address or "").strip()
    pin_m = _PIN_RE.search(addr)
    pincode = pin_m.group(1) if pin_m else None

    district = (csv_district or extract_district(addr) or "").strip()
    if not district and state in _CITY_UT_FALLBACKS:
        district = state

    stripped = _DIST_TAIL_RE.sub("", addr).strip(" ,")
    city = ""
    parts = [p.strip() for p in stripped.split(",") if p.strip()]
    for seg in reversed(parts):
        cand = _PIN_RE.sub("", seg).strip(" .,-")
        if not cand or len(cand) < 3 or len(cand) > 35:
            continue
        low = cand.lower()
        if low == (state or "").strip().lower():
            continue
        if _JUNK_CITY_RE.search(cand) or any(ch.isdigit() for ch in cand):
            continue
        if not re.match(r"^[A-Za-z][A-Za-z\s.&()-]{2,}$", cand):
            continue
        city = cand.title() if cand.isupper() else cand
        break

    if not city:
        city = district or (state if state in _CITY_UT_FALLBACKS else "")

    return city, district or city, pincode


def is_confirmed_rebrand_duplicate(ext_row: dict[str, str], db_by_state: dict[str, list[dict[str, Any]]]) -> str | None:
    """Detect genuine same-bank duplicates/rebrands (prefix duplicates like 'Bsu Chc Owk', or same phone+district+core match)."""
    ext_name = norm_text(ext_row.get("name") or "")
    ext_dist = norm_text(ext_row.get("district") or "")
    state_rows = db_by_state.get(canonical_state_key(ext_row.get("state")), [])

    for db in state_rows:
        db_name = norm_text(db.get("name") or "")
        if len(ext_name) >= 8 and len(db_name) >= 8 and (
            db_name == ext_name
            or db_name.startswith(ext_name + " ")
            or ext_name.startswith(db_name + " ")
        ):
            db_dist = norm_text(db.get("district") or db.get("city") or "")
            if not ext_dist or not db_dist or ext_dist == db_dist or ext_dist in db_dist or db_dist in ext_dist:
                return str(db.get("name") or "")

    ext_phones = extract_phone_candidates(ext_row.get("phone") or "")
    if not ext_phones:
        return None
    ext_addr = norm_address_tokens(ext_row.get("address") or "") - {ext_dist, "dist", "tal", "road", "india"}
    generic = {"blood", "bank", "centre", "center", "trust", "charitable", "hospital", "medical", "voluntary"}
    ext_name_words = [w for w in ext_name.split() if w not in generic]
    ext_name_core = " ".join(ext_name_words)

    for db in state_rows:
        db_phones = extract_phone_candidates(db.get("phone") or "")
        if not (ext_phones & db_phones):
            continue
        db_dist = norm_text(db.get("district") or db.get("city") or "")
        same_dist = bool(ext_dist and db_dist and (ext_dist == db_dist or ext_dist in db_dist or db_dist in ext_dist))
        if not same_dist:
            continue

        db_addr = norm_address_tokens(db.get("address") or "") - {db_dist, "dist", "tal", "road", "india"}
        db_name_words = [w for w in norm_text(db.get("name") or "").split() if w not in generic]
        db_name_core = " ".join(db_name_words)

        addr_overlap = (len(ext_addr & db_addr) / len(ext_addr | db_addr)) if (ext_addr and db_addr) else 0.0
        if addr_overlap >= 0.50:
            return str(db.get("name") or "")

        # Catch DB entries where street address was concatenated inside name (e.g. Vijayawada NTR pair)
        db_name_addr_overlap = len(ext_addr & set(norm_text(db.get("name") or "").split()))
        if db_name_addr_overlap >= 3:
            return str(db.get("name") or "")

        # Catch minor spelling drift or parent-trust prefix on same phone in same district
        if ext_name_core and db_name_core:
            if db_name_core in ext_name_core or ext_name_core in db_name_core or jaro_winkler(ext_name_core, db_name_core) >= 0.85:
                return str(db.get("name") or "")
            if any(jaro_winkler(ew, dw) >= 0.90 for ew in ext_name_words for dw in db_name_words if len(ew) >= 5 and len(dw) >= 5) and len(set(ext_name_words) | set(db_name_words)) <= 10:
                if sum(1 for ew in ext_name_words if any(jaro_winkler(ew, dw) >= 0.88 for dw in db_name_words)) >= 2:
                    return str(db.get("name") or "")
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate missing e-RaktKosh SQL migration.")
    parser.add_argument(
        "--include-bsu",
        action="store_true",
        help="Include Blood Storage Units (BSUs) in addition to licensed Blood Banks.",
    )
    args = parser.parse_args()

    if not MISSING_CSV.exists():
        print(f"ERROR: Missing input CSV: {MISSING_CSV}", file=sys.stderr)
        return 1

    env = load_env(PROJECT_ROOT)
    db_rows = load_supabase_banks(env["VITE_SUPABASE_URL"], env["VITE_SUPABASE_ANON_KEY"])
    existing_source_ids = {str(r.get("source_id") or "").strip() for r in db_rows if r.get("source_id")}
    db_by_state: dict[str, list[dict[str, Any]]] = {}
    for r in db_rows:
        db_by_state.setdefault(canonical_state_key(r.get("state")), []).append(r)

    all_missing = list(csv.DictReader(MISSING_CSV.open(encoding="utf-8")))
    csv_rows = all_missing if args.include_bsu else [r for r in all_missing if r.get("facility_type") != "BSU"]
    to_insert: list[dict[str, Any]] = []
    skipped_dups: list[tuple[str, str, str]] = []
    seen_source_ids = set(existing_source_ids)

    for r in csv_rows:
        dup_name = is_confirmed_rebrand_duplicate(r, db_by_state)
        if dup_name:
            skipped_dups.append((r["state"], r["name"], dup_name))
            continue

        state = r["state"].strip()
        name = r["name"].strip()
        address = (r.get("address") or "").strip() or state
        city, district, pincode = parse_city_district_pincode(address, r.get("district") or "", state)
        phone, email = clean_phone_and_email(r.get("phone") or "", r.get("email") or "")

        lat = float(r["latitude"]) if (r.get("latitude") or "").strip() else None
        lng = float(r["longitude"]) if (r.get("longitude") or "").strip() else None
        if lat is not None and lng is not None and (lat == 0.0 or lng == 0.0):
            lat, lng = None, None

        src_id = make_bank_id(state, name, address)
        if src_id in seen_source_ids:
            hcode = (r.get("hospital_code") or "").strip()
            src_id = f"eraktkosh_{hcode}" if hcode else make_bank_id(state, f"{name}|{city}", address)
        seen_source_ids.add(src_id)

        ftype = (r.get("facility_type") or "Blood Bank").strip() or "Blood Bank"
        is_bsu = ftype.upper() == "BSU" or name.lower().endswith(" bsu")

        to_insert.append({
            "source_id": src_id,
            "name": name,
            "state": state,
            "district": district or None,
            "city": city or None,
            "address": address,
            "pincode": pincode,
            "phone": phone,
            "email": email,
            "category": (r.get("category") or "").strip() or None,
            "facility_type": "BSU" if is_bsu else ftype,
            "verified": True,
            "component_enabled": False if is_bsu else True,
            "latitude": lat,
            "longitude": lng,
            "source": "eraktkosh_directory_sync_2026-11-27",
        })

    cols = [
        "source_id", "name", "state", "district", "city", "address", "pincode",
        "phone", "email", "category", "facility_type", "verified",
        "component_enabled", "latitude", "longitude", "source",
    ]
    chunk_size = 500
    insert_blocks: list[str] = []
    for start in range(0, len(to_insert), chunk_size):
        chunk = to_insert[start : start + chunk_size]
        values_sql = ",\n".join(
            f"  ({', '.join(sql_literal(row[c]) for c in cols)})"
            for row in chunk
        )
        insert_blocks.append(
            f"INSERT INTO public.blood_banks ({', '.join(cols)})\nVALUES\n{values_sql}\nON CONFLICT (source_id) DO NOTHING;"
        )
    all_inserts_sql = "\n\n".join(insert_blocks)
    bsu_inserted = sum(1 for r in to_insert if r["facility_type"] == "BSU")
    bb_inserted = len(to_insert) - bsu_inserted

    sql = f"""-- =============================================================================
-- Migration: 202611280001_sync_missing_eraktkosh_blood_banks.sql
-- Purpose:
--   1. Insert {bb_inserted} missing licensed Blood Banks + {bsu_inserted} BSUs ({len(to_insert)} total)
--      from official e-RaktKosh (including Lakshadweep and Chhindwara BSUs/banks).
--   2. Backfill NULL/blank city & district fields on existing rows so city-level
--      directory and Karishma searches find them consistently.
--   3. Rebuild public.stock_bank_mapping with bijective safety invariants so live
--      blood stock in blood_stock_import_staging links to all new centers.
-- =============================================================================

BEGIN;

SET LOCAL statement_timeout = '120s';

-- 1. Idempotent insert of {len(to_insert)} missing e-RaktKosh facilities ({bb_inserted} Blood Banks + {bsu_inserted} BSUs)
{all_inserts_sql}

-- 2. Backfill NULL/blank city & district values on existing rows
UPDATE public.blood_banks
   SET city = trim(district)
 WHERE (city IS NULL OR trim(city) = '')
   AND district IS NOT NULL
   AND length(trim(district)) >= 3;

UPDATE public.blood_banks
   SET district = state,
       city = COALESCE(NULLIF(trim(city), ''), state)
 WHERE state IN ('Chandigarh', 'Delhi', 'Lakshadweep', 'Puducherry')
   AND ((city IS NULL OR trim(city) = '') OR (district IS NULL OR trim(district) = ''));

-- 3. Rebuild public.stock_bank_mapping with bijective safety checks
CREATE TEMP TABLE _candidate_mapping (
    source_bank_id text NOT NULL,
    blood_bank_id uuid NOT NULL,
    match_method text NOT NULL,
    match_confidence text NOT NULL
) ON COMMIT DROP;

WITH
source_id_candidates AS (
  SELECT DISTINCT s.bank_id, bb.id AS blood_bank_id
  FROM public.blood_stock_import_staging s
  JOIN public.blood_banks bb
    ON s.bank_id = bb.source_id
   AND s.state = bb.state
),
claimed_source_id_src AS (
  SELECT bank_id FROM source_id_candidates
),
claimed_source_id_bb AS (
  SELECT blood_bank_id FROM source_id_candidates
),
phone_candidates AS (
  SELECT DISTINCT s.bank_id, bb.id AS blood_bank_id
  FROM public.blood_stock_import_staging s
  JOIN public.blood_banks bb
    ON lower(regexp_replace(s.phone, '[^0-9]', '', 'g')) = lower(regexp_replace(bb.phone, '[^0-9]', '', 'g'))
    AND s.state = bb.state
  WHERE s.bank_id NOT IN (SELECT bank_id FROM claimed_source_id_src)
    AND bb.id NOT IN (SELECT blood_bank_id FROM claimed_source_id_bb)
    AND s.phone IS NOT NULL AND trim(s.phone) <> ''
    AND length(regexp_replace(s.phone, '[^0-9]', '', 'g')) >= 6
),
phone_unique AS (
  SELECT bank_id, blood_bank_id
  FROM (
    SELECT bank_id, blood_bank_id,
           count(*) OVER (PARTITION BY bank_id) AS cnt_bank,
           count(*) OVER (PARTITION BY blood_bank_id) AS cnt_bb
    FROM phone_candidates
  ) t
  WHERE cnt_bank = 1 AND cnt_bb = 1
),
claimed_phone_src AS (
  SELECT bank_id FROM phone_unique
),
claimed_phone_bb AS (
  SELECT blood_bank_id FROM phone_unique
),
name_candidates AS (
  SELECT DISTINCT s.bank_id, bb.id AS blood_bank_id
  FROM public.blood_stock_import_staging s
  JOIN public.blood_banks bb
    ON lower(trim(s.bank_name)) = lower(trim(bb.name))
    AND s.state = bb.state
  WHERE s.bank_id NOT IN (SELECT bank_id FROM claimed_source_id_src)
    AND s.bank_id NOT IN (SELECT bank_id FROM claimed_phone_src)
    AND bb.id NOT IN (SELECT blood_bank_id FROM claimed_source_id_bb)
    AND bb.id NOT IN (SELECT blood_bank_id FROM claimed_phone_bb)
),
name_unique AS (
  SELECT bank_id, blood_bank_id
  FROM (
    SELECT bank_id, blood_bank_id,
           count(*) OVER (PARTITION BY bank_id) AS cnt_bank,
           count(*) OVER (PARTITION BY blood_bank_id) AS cnt_bb
    FROM name_candidates
  ) t
  WHERE cnt_bank = 1 AND cnt_bb = 1
)
INSERT INTO _candidate_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
SELECT bank_id, blood_bank_id, 'source_id_exact', 'high'
FROM source_id_candidates
UNION ALL
SELECT bank_id, blood_bank_id, 'phone_state_unique', 'high'
FROM phone_unique
UNION ALL
SELECT bank_id, blood_bank_id, 'name_state_unique', 'high_fallback'
FROM name_unique;

DO $$
DECLARE
    v_total integer;
    v_dup_src integer;
    v_dup_bb integer;
BEGIN
    SELECT count(*) INTO v_total FROM _candidate_mapping;
    IF v_total < 3500 THEN
        RAISE EXCEPTION 'Safety check failed: Candidate mapping count % below 3,500', v_total;
    END IF;
    SELECT count(*) INTO v_dup_src FROM (SELECT source_bank_id FROM _candidate_mapping GROUP BY source_bank_id HAVING count(*) > 1) t;
    IF v_dup_src > 0 THEN
        RAISE EXCEPTION 'Safety check failed: % duplicate source_bank_id entries', v_dup_src;
    END IF;
    SELECT count(*) INTO v_dup_bb FROM (SELECT blood_bank_id FROM _candidate_mapping GROUP BY blood_bank_id HAVING count(*) > 1) t;
    IF v_dup_bb > 0 THEN
        RAISE EXCEPTION 'Safety check failed: % duplicate blood_bank_id entries', v_dup_bb;
    END IF;
END $$;

TRUNCATE TABLE public.stock_bank_mapping;

INSERT INTO public.stock_bank_mapping (source_bank_id, blood_bank_id, match_method, match_confidence)
SELECT source_bank_id, blood_bank_id, match_method, match_confidence
FROM _candidate_mapping;

COMMIT;
"""
    OUTPUT_SQL.write_text(sql, encoding="utf-8")
    print(f"Generated {OUTPUT_SQL}")
    print(f"  Licensed Blood Banks prepared for insert: {len(to_insert)}")
    print(f"  Confirmed rebrand duplicates skipped: {len(skipped_dups)}")
    for st, ext_n, db_n in skipped_dups:
        print(f"    - Skipped [{st}] '{ext_n}' (already DB '{db_n}')")
    print(f"  With non-empty city: {sum(1 for r in to_insert if r['city'])}")
    print(f"  With Lakshadweep: {[r['name'] for r in to_insert if r['state'] == 'Lakshadweep']}")
    print(f"  With Chhindwara: {[r['name'] for r in to_insert if r['district'] == 'Chhindwara']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
