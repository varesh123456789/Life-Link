"""
National Blood Registry Stock Connector
======================================
Fetches blood stock availability from the official Ministry of Health and
Family Welfare (MoHFW) National Blood Registry portal API.

Outputs a CSV matching the blood_stock_import_staging schema.

Output CSV columns:
  bank_id, state, bank_name, address, phone, email,
  category, bank_type, component, blood_group, blood_group_canonical,
  stock_count, last_updated, scraped_at

Bank IDs are deterministic SHA-256 hashes: bank_<hex16> derived from
  (state, bank_name, address_prefix). This guarantees the same bank
  produces the same bank_id across runs so that stock_bank_mapping
  joins remain stable.

Usage:
  python scripts/scrape_national_stock.py [--out PATH] [--state "State Name"] [--no-headless]

Exit Codes:
  0: Success (all or acceptable partial scrape completed, CSV written)
  1: Unexpected or system failure
  3: Upstream National Blood Registry network / connectivity failure (NetworkFailure)
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

# --- Constants & Endpoints -----------------------------------------------------

PORTAL_URL = "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/"
API_URL = "https://eraktkosh.mohfw.gov.in/eraktkoshPortal/eraktkosh/blood-availability"

# All 36 Indian states/UTs mapped to official MoHFW portal codes
STATE_CODE_MAPPING: list[tuple[str, str]] = [
    ("Andaman and Nicobar Islands", "35"),
    ("Andhra Pradesh", "28"),
    ("Arunachal Pradesh", "12"),
    ("Assam", "18"),
    ("Bihar", "10"),
    ("Chandigarh", "94"),
    ("Chhattisgarh", "22"),
    ("Dadra And Nagar Haveli", "25"),
    ("Daman and Diu", "25"),
    ("Delhi", "97"),
    ("Goa", "30"),
    ("Gujarat", "24"),
    ("Haryana", "96"),
    ("Himachal Pradesh", "92"),
    ("Jammu And Kashmir", "91"),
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

STATE_TO_CODE: dict[str, str] = dict(STATE_CODE_MAPPING)

BLOOD_GROUP_CANONICAL: dict[str, str] = {
    "a+ve": "A+", "a+": "A+", "a positive": "A+",
    "b+ve": "B+", "b+": "B+", "b positive": "B+",
    "ab+ve": "AB+", "ab+": "AB+", "ab positive": "AB+",
    "o+ve": "O+", "o+": "O+", "o positive": "O+",
    "a-ve": "A-", "a-": "A-", "a negative": "A-",
    "b-ve": "B-", "b-": "B-", "b negative": "B-",
    "ab-ve": "AB-", "ab-": "AB-", "ab negative": "AB-",
    "o-ve": "O-", "o-": "O-", "o negative": "O-",
    "oh-ve": "Oh-", "oh+ve": "Oh+", "oh+": "Oh+", "oh-": "Oh-",
}

COMPONENT_CANONICAL: dict[str, str] = {
    "whole blood": "Whole Blood",
    "wb": "Whole Blood",
    "packed red blood cells": "Packed Red Blood Cells",
    "packed rbc": "Packed Red Blood Cells",
    "prbc": "Packed Red Blood Cells",
    "fresh frozen plasma": "Fresh Frozen Plasma",
    "ffp": "Fresh Frozen Plasma",
    "platelet concentrate": "Platelet Concentrate",
    "platelets": "Platelet Concentrate",
    "plt": "Platelet Concentrate",
    "single donor platelets": "Single Donor Platelets",
    "single donor platelet": "Single Donor Platelets",
    "sdp": "Single Donor Platelets",
    "cryoprecipitate": "Cryoprecipitate",
    "cryo": "Cryoprecipitate",
    "cp": "Cryoprecipitate",
    "random donor platelets": "Random Donor Platelets",
    "rdp": "Random Donor Platelets",
    "leukoreduced rbc": "Leukoreduced RBC",
    "plasma": "Plasma",
}

CATEGORY_CANONICAL: dict[str, str] = {
    "government": "Government",
    "govt": "Government",
    "govt.": "Government",
    "charitable/vol": "Charitable/Vol",
    "charitable": "Charitable/Vol",
    "charity": "Charitable/Vol",
    "voluntary": "Charitable/Vol",
    "red cross": "Charitable/Vol",
    "private": "Private",
}

OUTPUT_COLUMNS = [
    "bank_id", "state", "bank_name", "address", "phone", "email",
    "category", "bank_type", "component", "blood_group", "blood_group_canonical",
    "stock_count", "last_updated", "scraped_at",
]

DEFAULT_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/124.0.0.0 Safari/537.36"
)


# --- Network Failure Exception -------------------------------------------------

class NetworkFailure(Exception):
    """Raised when National Blood Registry API is unreachable after all pre-flight retry attempts."""
    pass


# --- Helpers -------------------------------------------------------------------

def check_connectivity(max_retries: int = 3, base_delay: int = 5) -> bool:
    """Pre-flight check: can we reach the National Blood Registry portal / blood availability API?

    Retries with exponential backoff (5s, 10s, 20s).
    Returns True on first successful response, False after all retries.
    """
    check_url = f"{API_URL}?stateCode=97"
    for attempt in range(1, max_retries + 1):
        try:
            req = urllib.request.Request(
                check_url,
                headers={"User-Agent": DEFAULT_USER_AGENT, "Accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=15) as resp:
                if resp.status == 200:
                    print(f"  Connectivity check: National Blood Registry API reachable (attempt {attempt}/{max_retries})", flush=True)
                    return True
        except Exception as e:
            wait_time = base_delay * (2 ** (attempt - 1))
            print(f"  Connectivity check attempt {attempt}/{max_retries} failed: {e}", flush=True)
            if attempt < max_retries:
                print(f"  Retrying in {wait_time}s...", flush=True)
                time.sleep(wait_time)

    print("  Connectivity check: all retries exhausted.", flush=True)
    return False


def make_bank_id(state: str, name: str, address: str) -> str:
    """Deterministic SHA-256 bank_id from (state, name, address)."""
    raw = "|".join([
        (state or "").strip().lower(),
        (name or "").strip().lower(),
        (address or "")[:80].strip().lower(),
    ])
    h = hashlib.sha256(raw.encode()).hexdigest()[:16]
    return f"bank_{h}"


def canonical_blood_group(raw: str) -> str:
    key = raw.strip().lower().replace("\u2212", "-").replace("\u2013", "-").replace(" ", "")
    return BLOOD_GROUP_CANONICAL.get(key, "")


def canonical_component(raw: str) -> str:
    key = raw.strip().lower()
    return COMPONENT_CANONICAL.get(key, raw.strip().title())


def canonical_category(raw: str) -> str:
    key = raw.strip().lower()
    for k, v in CATEGORY_CANONICAL.items():
        if key.startswith(k):
            return v
    return raw.strip()


def now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S")


def parse_contact(contact_str: str) -> tuple[str, str]:
    """Extract phone and email from hospital contact string."""
    phone = ""
    email = ""
    if not contact_str:
        return "", ""

    p_match = re.search(r"Phone:\s*([^,]+)", contact_str, re.IGNORECASE)
    if p_match:
        phone = re.sub(r"[^\d+\-,]", "", p_match.group(1)).strip(",-")
    else:
        nums = re.findall(r"(?:\+?91[\s-]?)?[6-9]\d{9}|(?:\d{2,5}[\s-]?)?\d{6,8}", contact_str)
        if nums:
            phone = nums[0]

    e_match = re.search(r"Email:\s*([^,]+)", contact_str, re.IGNORECASE)
    if e_match:
        email = e_match.group(1).strip().lower()
    else:
        emails = re.findall(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", contact_str)
        if emails:
            email = emails[0].lower()

    return phone, email


def parse_qty_string(qty_str: str) -> dict[str, int]:
    """Parse comma-separated blood group quantities like 'B-Ve : 1, AB+Ve : 1'."""
    res: dict[str, int] = {}
    if not qty_str:
        return res
    for part in qty_str.split(","):
        part = part.strip()
        if not part or ":" not in part:
            continue
        grp, _, qty = part.partition(":")
        grp = grp.strip()
        digits = re.sub(r"[^\d]", "", qty.strip())
        if grp and digits.isdigit():
            res[grp] = int(digits)
    return res


def fetch_state_api(state_code: str, max_retries: int = 3, timeout: int = 25) -> list[dict]:
    """Query official MoHFW blood-availability endpoint for a given state code."""
    url = f"{API_URL}?stateCode={state_code}"
    req = urllib.request.Request(
        url,
        headers={"User-Agent": DEFAULT_USER_AGENT, "Accept": "application/json"},
    )
    for attempt in range(1, max_retries + 1):
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                if resp.status == 200:
                    payload = json.loads(resp.read().decode("utf-8"))
                    if isinstance(payload, list):
                        return payload
                    return []
        except (urllib.error.URLError, TimeoutError) as e:
            if attempt == max_retries:
                print(f"  [WARN] Failed to fetch stateCode {state_code} after {max_retries} attempts: {e}", file=sys.stderr)
            time.sleep(1.0 * attempt)
        except Exception as e:
            print(f"  [ERROR] Unexpected error parsing stateCode {state_code}: {e}", file=sys.stderr)
            break
    return []


def transform_hospital_record(
    hospital: dict,
    target_state: str,
    scraped_at: str,
    seen_triples: set[tuple[str, str, str]],
) -> list[dict]:
    """Transform an API hospital dictionary into standard 14-column CSV row dicts."""
    rows: list[dict] = []
    bank_name = (hospital.get("hospitalname") or "").strip()
    if not bank_name:
        return rows

    address = (hospital.get("hospitaladd") or "").strip()
    contact = hospital.get("hospitalcontact") or ""
    phone, email = parse_contact(contact)
    category = canonical_category(hospital.get("hospitalType") or "")
    bank_type = hospital.get("type") or "Blood Bank"
    last_updated = hospital.get("entrydate") or ""

    bank_id = make_bank_id(target_state, bank_name, address)

    components_dict = hospital.get("components")
    if not isinstance(components_dict, dict):
        return rows

    for comp_raw, comp_data in components_dict.items():
        if not isinstance(comp_data, dict):
            continue
        comp_canonical = canonical_component(comp_raw)

        # Skip unrecognized / non-standard experimental components to maintain data quality
        from validate_stock import VALID_COMPONENTS
        if comp_canonical not in VALID_COMPONENTS:
            continue

        avail_map = parse_qty_string(comp_data.get("available_WithQty") or "")
        not_avail_map = parse_qty_string(comp_data.get("not_available_WithQty") or "")

        # Merge both dictionaries (available counts take precedence over zero-counts)
        all_groups = {**not_avail_map, **avail_map}

        for grp_raw, qty in all_groups.items():
            grp_canonical = canonical_blood_group(grp_raw)
            if not grp_canonical:
                continue

            triple = (bank_id, comp_canonical, grp_canonical)
            if triple in seen_triples:
                continue
            seen_triples.add(triple)

            rows.append({
                "bank_id": bank_id,
                "state": target_state,
                "bank_name": bank_name,
                "address": address,
                "phone": phone,
                "email": email,
                "category": category,
                "bank_type": bank_type,
                "component": comp_canonical,
                "blood_group": grp_raw,
                "blood_group_canonical": grp_canonical,
                "stock_count": qty,
                "last_updated": last_updated,
                "scraped_at": scraped_at,
            })

    return rows


# --- Core Pipeline -------------------------------------------------------------

def scrape_national_stock(
    out_path: Path,
    target_states: list[str] | None = None,
    headless: bool = True,
) -> int:
    """Fetch blood stock availability for requested states. Returns total rows written."""
    scraped_at = now_iso()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    # 1. Pre-flight connectivity check
    print("Checking National Blood Registry API connectivity...", flush=True)
    if not check_connectivity():
        print(
            "CRITICAL: National Blood Registry pre-flight connectivity check failed "
            "after 3 retries. Upstream API is unreachable.",
            file=sys.stderr,
        )
        raise NetworkFailure("National Blood Registry API unreachable after 3 retries")

    # 2. Determine target jurisdictions
    states_to_process: list[tuple[str, str]] = []
    if target_states:
        for s in target_states:
            code = STATE_TO_CODE.get(s)
            if code:
                states_to_process.append((s, code))
            else:
                print(f"  WARNING: Unknown requested state '{s}' — skipping", file=sys.stderr)
    else:
        states_to_process = STATE_CODE_MAPPING

    total_rows = 0
    seen_triples: set[tuple[str, str, str]] = set()
    queried_cache: dict[str, list[dict]] = {}

    print(f"Fetching blood stock for {len(states_to_process)} state jurisdiction(s)...", flush=True)

    with open(out_path, "w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=OUTPUT_COLUMNS)
        writer.writeheader()

        for state_name, state_code in states_to_process:
            print(f"  Fetching state: {state_name} (code {state_code}) ...", flush=True)
            if state_code not in queried_cache:
                banks = fetch_state_api(state_code)
                queried_cache[state_code] = banks
            else:
                banks = queried_cache[state_code]

            state_rows: list[dict] = []
            for b in banks:
                b_addr = (b.get("hospitaladd") or "").strip().lower()

                # Handle merged UT Code 25: Dadra & Nagar Haveli vs Daman & Diu
                if state_code == "25":
                    if "daman" in b_addr or "diu" in b_addr:
                        if state_name != "Daman and Diu":
                            continue
                    else:
                        if state_name != "Dadra And Nagar Haveli":
                            continue

                records = transform_hospital_record(b, state_name, scraped_at, seen_triples)
                state_rows.extend(records)

            for row in state_rows:
                writer.writerow({col: row.get(col, "") for col in OUTPUT_COLUMNS})

            total_rows += len(state_rows)
            print(f"    {state_name}: {len(banks)} banks, {len(state_rows)} rows (Running total: {total_rows:,})", flush=True)

    print(f"\nDone. {total_rows:,} rows written to {out_path}", flush=True)
    return total_rows


# --- CLI -----------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape National Blood Registry stock data from MoHFW REST API")
    parser.add_argument("--out", default="blood_stock_scraped.csv",
                        help="Output CSV path (default: blood_stock_scraped.csv)")
    parser.add_argument("--state", default=None, action="append",
                        help="Scrape only this state (repeatable)")
    parser.add_argument("--headless", default=True, action=argparse.BooleanOptionalAction,
                        help="Unused flag kept for backward CLI compatibility (default: True)")
    args = parser.parse_args()

    try:
        n = scrape_national_stock(Path(args.out), target_states=args.state, headless=args.headless)
    except NetworkFailure:
        sys.exit(3)
    except Exception as e:
        print(f"CRITICAL: Unhandled scraper error: {e}", file=sys.stderr)
        sys.exit(1)

    sys.exit(0 if n >= 0 else 1)


if __name__ == "__main__":
    main()
