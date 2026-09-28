"""
e-RaktKosh Blood Stock Scraper
===============================
Scrapes blood stock availability from https://eraktkosh.in using Playwright
and outputs a CSV matching the blood_stock_import_staging schema.

Output CSV columns:
  bank_id, state, bank_name, address, phone, email,
  category, bank_type, component, blood_group, blood_group_canonical,
  stock_count, last_updated, scraped_at

Bank IDs are deterministic SHA-256 hashes: bank_<hex16> derived from
  (state, bank_name, address_prefix).  This guarantees the same bank
  produces the same bank_id across scrape runs so that stock_bank_mapping
  joins remain stable.

Usage:
  python scripts/scrape_eraktkosh.py [--out PATH] [--state "State Name"] [--headless]

Requirements:
  pip install playwright
  playwright install chromium
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

try:
    from playwright.sync_api import sync_playwright, TimeoutError as PWTimeout
except ImportError:
    print("ERROR: playwright not installed. Run: python -m pip install playwright && playwright install chromium", file=sys.stderr)
    sys.exit(1)

# --- Constants -----------------------------------------------------------------
BASE_URL = "https://eraktkosh.in"
SEARCH_URL = f"{BASE_URL}/BLDAHIMS/bloodbank/transactions/hsbctransaction.cnt"

# All 36 Indian states/UTs used by e-RaktKosh
ALL_STATES = [
    "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh",
    "Assam", "Bihar", "Chandigarh", "Chhattisgarh",
    "Dadra And Nagar Haveli", "Daman and Diu", "Delhi",
    "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
    "Jammu And Kashmir", "Jharkhand", "Karnataka", "Kerala",
    "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra",
    "Manipur", "Meghalaya", "Mizoram", "Nagaland",
    "Odisha", "Puducherry", "Punjab", "Rajasthan",
    "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
    "Uttar Pradesh", "Uttarakhand", "West Bengal",
]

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

COMPONENT_CANONICAL = {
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
    "sdp": "Single Donor Platelets",
    "cryoprecipitate": "Cryoprecipitate",
    "cryo": "Cryoprecipitate",
    "cp": "Cryoprecipitate",
    "random donor platelets": "Random Donor Platelets",
    "rdp": "Random Donor Platelets",
    "leukoreduced rbc": "Leukoreduced RBC",
}

CATEGORY_CANONICAL = {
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

# --- Network Failure Exception ------------------------------------------------

class NetworkFailure(Exception):
    """Raised when e-RaktKosh is unreachable after all pre-flight retry attempts."""
    pass


# --- Helpers -------------------------------------------------------------------

def check_connectivity(page, max_retries: int = 3, base_delay: int = 5) -> bool:
    """Pre-flight check: can we reach the e-RaktKosh landing page?

    Retries with exponential backoff (5s, 10s, 20s).
    Returns True on first successful navigation, False after all retries.
    """
    for attempt in range(1, max_retries + 1):
        try:
            page.goto(BASE_URL, timeout=30000, wait_until="domcontentloaded")
            print(f"  Connectivity check: e-RaktKosh reachable (attempt {attempt}/{max_retries})", flush=True)
            return True
        except Exception as e:
            wait_time = base_delay * (2 ** (attempt - 1))
            print(f"  Connectivity check attempt {attempt}/{max_retries} failed: {e}", flush=True)
            if attempt < max_retries:
                print(f"  Retrying in {wait_time}s...", flush=True)
                page.wait_for_timeout(wait_time * 1000)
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
    key = raw.strip().lower().replace("\\u2212", "-").replace("\\u2013", "-")
    return BLOOD_GROUP_CANONICAL.get(key, raw.strip())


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


# --- Scraper -------------------------------------------------------------------

def parse_stock_table(page, state: str, scraped_at: str) -> list[dict]:
    """Parse the blood stock table on the current page into row dicts."""
    rows = []
    try:
        page.wait_for_selector("table", timeout=15000)
    except PWTimeout:
        return rows

    data = page.evaluate("""() => {
        const result = [];
        const tables = document.querySelectorAll('table');
        tables.forEach(tbl => {
            const rows = tbl.querySelectorAll('tr');
            rows.forEach(tr => {
                const cells = Array.from(tr.querySelectorAll('td,th')).map(c => c.innerText.trim());
                if (cells.length >= 5) result.push(cells);
            });
        });
        return result;
    }""")

    header_idx = -1
    header = []
    for i, row in enumerate(data):
        joined = " ".join(row).lower()
        if any(k in joined for k in ["blood group", "blood bank", "component", "stock"]):
            header_idx = i
            header = [c.lower() for c in row]
            break

    if header_idx < 0:
        return rows

    def col(name: str) -> int:
        for j, h in enumerate(header):
            if name in h:
                return j
        return -1

    col_bank = col("blood bank")
    col_addr = col("address")
    col_phone = col("phone")
    col_email = col("email")
    col_cat = col("category")
    col_comp = col("component")
    col_grp = col("blood group")
    col_count = col("stock")
    col_updated = col("last updated") if col("last updated") >= 0 else col("updated")

    for row in data[header_idx + 1:]:
        if not row:
            continue
        max_needed = max(c for c in [col_bank, col_comp, col_grp, col_count] if c >= 0)
        if len(row) < max_needed + 1:
            continue

        def cell(idx: int) -> str:
            if idx < 0 or idx >= len(row):
                return ""
            return row[idx].strip()

        bank_name = cell(col_bank)
        if not bank_name or bank_name.lower() in ("", "blood bank name", "bank name"):
            continue

        address = cell(col_addr)
        phone = re.sub(r"[^\\d+\\-,]", "", cell(col_phone))
        email = cell(col_email).lower()
        category = canonical_category(cell(col_cat))
        component = canonical_component(cell(col_comp)) if col_comp >= 0 else "Whole Blood"
        blood_group = cell(col_grp)
        blood_group_can = canonical_blood_group(blood_group)
        try:
            stock_count = int(re.sub(r"[^\\d]", "", cell(col_count))) if col_count >= 0 else 0
        except ValueError:
            stock_count = 0
        last_updated = cell(col_updated) if col_updated >= 0 else ""

        bank_id = make_bank_id(state, bank_name, address)

        rows.append({
            "bank_id": bank_id,
            "state": state,
            "bank_name": bank_name,
            "address": address,
            "phone": phone,
            "email": email,
            "category": category,
            "bank_type": "Blood Bank",
            "component": component,
            "blood_group": blood_group,
            "blood_group_canonical": blood_group_can,
            "stock_count": stock_count,
            "last_updated": last_updated,
            "scraped_at": scraped_at,
        })

    return rows


def scrape_state(page, state: str, scraped_at: str) -> list[dict]:
    """Navigate to e-RaktKosh stock page for a given state and scrape all rows."""
    print(f"  Scraping state: {state} ...", flush=True)
    all_rows: list[dict] = []
    try:
        # Navigate to the blood bank search/stock page
        page.goto(BASE_URL, timeout=30000, wait_until="domcontentloaded")
        page.wait_for_timeout(2000)

        # Try to use state dropdown if present
        try:
            page.select_option(
                "select[name*='state'], select[id*='state'], select[id*='State']",
                label=state,
                timeout=5000,
            )
            page.wait_for_timeout(1000)
        except Exception:
            pass

        # Navigate to data endpoint directly with state filter
        params = f"pId=0&pDistrict=&pState={state}&pPincode=&pSrchBloodGrp=&pSrchBloodComp=&pBloodBankCode=&pCentre_type="
        page.goto(f"{SEARCH_URL}?{params}", timeout=30000, wait_until="domcontentloaded")
        page.wait_for_timeout(2000)

        rows = parse_stock_table(page, state, scraped_at)
        all_rows.extend(rows)

        # Handle pagination
        page_num = 1
        while True:
            try:
                next_btn = page.query_selector("a:text('Next'), a:text('>'), input[value='Next']")
                if not next_btn:
                    break
                next_btn.click()
                page.wait_for_timeout(2000)
                page_num += 1
                rows = parse_stock_table(page, state, scraped_at)
                if not rows:
                    break
                all_rows.extend(rows)
                print(f"    Page {page_num}: +{len(rows)} rows", flush=True)
            except Exception:
                break

    except Exception as e:
        print(f"  WARNING: Failed to scrape {state}: {e}", file=sys.stderr)

    print(f"  {state}: {len(all_rows)} rows scraped", flush=True)
    return all_rows


def scrape_eraktkosh(
    out_path: Path,
    target_states: list[str] | None = None,
    headless: bool = True,
) -> int:
    """Main scraping routine. Returns total rows written."""
    states = target_states or ALL_STATES
    scraped_at = now_iso()

    out_path.parent.mkdir(parents=True, exist_ok=True)
    total = 0

    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            headless=headless,
            args=["--no-sandbox", "--disable-setuid-sandbox"],
        )
        context = browser.new_context(
            user_agent=(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/124.0.0.0 Safari/537.36"
            ),
            viewport={"width": 1280, "height": 900},
            locale="en-IN",
        )
        page = context.new_page()

        # Pre-flight connectivity check before entering the state loop
        if not check_connectivity(page):
            print(
                "CRITICAL: e-RaktKosh pre-flight connectivity check failed "
                "after 3 retries. Aborting scrape to avoid wasting time on "
                "37 unreachable states.",
                file=sys.stderr,
            )
            context.close()
            browser.close()
            raise NetworkFailure("e-RaktKosh unreachable after 3 retries")

        with open(out_path, "w", newline="", encoding="utf-8") as fh:
            writer = csv.DictWriter(fh, fieldnames=OUTPUT_COLUMNS)
            writer.writeheader()

            for state in states:
                rows = scrape_state(page, state, scraped_at)
                for row in rows:
                    writer.writerow({col: row.get(col, "") for col in OUTPUT_COLUMNS})
                total += len(rows)
                print(f"Running total: {total} rows", flush=True)

        context.close()
        browser.close()

    print(f"\nDone. {total} rows written to {out_path}")
    return total


# --- CLI -----------------------------------------------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape e-RaktKosh blood stock data")
    parser.add_argument("--out", default="blood_stock_scraped.csv",
                        help="Output CSV path (default: blood_stock_scraped.csv)")
    parser.add_argument("--state", default=None, action="append",
                        help="Scrape only this state (repeatable)")
    parser.add_argument("--headless", default=True, action=argparse.BooleanOptionalAction,
                        help="Run browser headless (default: True)")
    args = parser.parse_args()

    try:
        n = scrape_eraktkosh(Path(args.out), target_states=args.state, headless=args.headless)
    except NetworkFailure:
        # Pre-flight connectivity failure — distinct from scraper completion
        sys.exit(3)
    sys.exit(0 if n >= 0 else 1)


if __name__ == "__main__":
    main()
