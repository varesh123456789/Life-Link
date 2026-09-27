"""
Blood Stock Staging Importer
=============================
Reads a blood stock CSV (produced by scrape_eraktkosh.py or any conforming
scraper) and upserts rows into blood_stock_import_staging via the Supabase
REST API using the anon key.

The staging table has no unique key, so this script:
  1. DELETES existing rows whose bank_id is in the incoming CSV
     (so we always have fresh stock data per bank)
  2. INSERTs new rows in batches of BATCH_SIZE

Why delete-then-insert rather than a true UPSERT?
  blood_stock_import_staging has no primary key, so PostgREST cannot do
  ON CONFLICT. Delete-and-reinsert per bank_id is the correct approach for
  a staging table that is refreshed wholesale.

Usage:
  python scripts/import_staging.py --csv blood_stock_scraped.csv [--dry-run]
  python scripts/import_staging.py --csv blood_stock_import_filtered.csv

Environment variables (read from .env in project root):
  VITE_SUPABASE_URL
  VITE_SUPABASE_ANON_KEY

  OR override via:
  SUPABASE_URL  SUPABASE_KEY
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from pathlib import Path

import requests

# --- Config --------------------------------------------------------------------
BATCH_SIZE = 500        # rows per INSERT request
DELETE_BATCH = 100      # bank_ids per DELETE request
MAX_RETRIES = 3
RETRY_DELAY = 2.0       # seconds between retries

STAGING_TABLE = "blood_stock_import_staging"

# Expected CSV columns (order doesn't matter for reading, must be present)
REQUIRED_COLS = {
    "bank_id", "state", "bank_name", "component",
    "blood_group", "blood_group_canonical", "stock_count",
}

OPTIONAL_COLS = {
    "address", "phone", "email", "category", "bank_type",
    "last_updated", "scraped_at",
}

ALL_COLS = list(REQUIRED_COLS | OPTIONAL_COLS)


# --- Env loading ---------------------------------------------------------------

def load_env(root: Path) -> dict[str, str]:
    env = {}
    env_file = root / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, _, v = line.partition("=")
            env[k.strip()] = v.strip()
    # Also check OS env (takes precedence)
    env.update({k: v for k, v in os.environ.items() if k.startswith("SUPABASE") or k.startswith("VITE_")})
    return env


# --- Supabase REST helpers ------------------------------------------------------

class SupabaseClient:
    def __init__(self, url: str, key: str):
        self.url = url.rstrip("/")
        self.headers = {
            "apikey": key,
            "Authorization": f"Bearer {key}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        }

    def _rest_url(self, table: str) -> str:
        return f"{self.url}/rest/v1/{table}"

    def delete_by_bank_ids(self, table: str, bank_ids: list[str], dry_run: bool = False) -> int:
        """DELETE rows where bank_id IN (bank_ids). Returns count deleted."""
        if dry_run:
            print(f"  [DRY-RUN] Would delete {len(bank_ids)} bank_id batch from {table}")
            return 0

        deleted = 0
        for i in range(0, len(bank_ids), DELETE_BATCH):
            batch = bank_ids[i:i + DELETE_BATCH]
            ids_csv = ",".join(batch)
            url = f"{self._rest_url(table)}?bank_id=in.({ids_csv})"
            for attempt in range(1, MAX_RETRIES + 1):
                try:
                    r = requests.delete(url, headers=self.headers, timeout=30)
                    if r.status_code in (200, 204):
                        deleted += len(batch)
                        break
                    else:
                        print(f"  WARNING: DELETE returned {r.status_code}: {r.text[:200]}", file=sys.stderr)
                        break
                except requests.RequestException as e:
                    if attempt == MAX_RETRIES:
                        raise
                    print(f"  Retry {attempt}/{MAX_RETRIES} after error: {e}", file=sys.stderr)
                    time.sleep(RETRY_DELAY * attempt)

        return deleted

    def insert_rows(self, table: str, rows: list[dict], dry_run: bool = False) -> int:
        """INSERT rows in batches. Returns count inserted."""
        if dry_run:
            print(f"  [DRY-RUN] Would insert {len(rows)} rows into {table}")
            return 0

        inserted = 0
        for i in range(0, len(rows), BATCH_SIZE):
            batch = rows[i:i + BATCH_SIZE]
            url = self._rest_url(table)
            for attempt in range(1, MAX_RETRIES + 1):
                try:
                    r = requests.post(
                        url,
                        headers=self.headers,
                        data=json.dumps(batch),
                        timeout=60,
                    )
                    if r.status_code in (200, 201, 204):
                        inserted += len(batch)
                        print(f"  Inserted batch {i // BATCH_SIZE + 1}: {i + len(batch)}/{len(rows)} rows", flush=True)
                        break
                    else:
                        print(f"  ERROR: INSERT returned {r.status_code}: {r.text[:400]}", file=sys.stderr)
                        break
                except requests.RequestException as e:
                    if attempt == MAX_RETRIES:
                        raise
                    print(f"  Retry {attempt}/{MAX_RETRIES}: {e}", file=sys.stderr)
                    time.sleep(RETRY_DELAY * attempt)

        return inserted

    def count(self, table: str) -> int:
        """Return count of rows in table (via Prefer: count=exact)."""
        headers = dict(self.headers)
        headers["Prefer"] = "count=exact"
        r = requests.get(
            f"{self._rest_url(table)}?select=*&limit=1",
            headers=headers,
            timeout=15,
        )
        cr = r.headers.get("content-range", "")
        if "/" in cr:
            try:
                return int(cr.split("/")[1])
            except ValueError:
                pass
        return -1


# --- CSV loading ---------------------------------------------------------------

def load_csv(path: Path) -> list[dict]:
    """Load and validate the CSV. Returns list of row dicts."""
    if not path.exists():
        print(f"ERROR: CSV not found: {path}", file=sys.stderr)
        sys.exit(1)

    rows = []
    with open(path, "r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        if not reader.fieldnames:
            print("ERROR: CSV has no headers", file=sys.stderr)
            sys.exit(1)

        missing = REQUIRED_COLS - set(reader.fieldnames)
        if missing:
            print(f"ERROR: CSV missing required columns: {missing}", file=sys.stderr)
            sys.exit(1)

        for i, row in enumerate(reader, start=2):
            bank_id = row.get("bank_id", "").strip()
            if not bank_id:
                print(f"  WARNING: Skipping row {i} -- empty bank_id", file=sys.stderr)
                continue

            # Coerce stock_count to int
            try:
                row["stock_count"] = int(str(row.get("stock_count", 0)).strip() or "0")
            except ValueError:
                row["stock_count"] = 0

            # Keep only known columns to avoid schema mismatch
            clean = {k: row.get(k, "") for k in ALL_COLS}
            clean["bank_id"] = bank_id
            rows.append(clean)

    return rows


# --- Main ----------------------------------------------------------------------

def run_import(csv_path: Path, dry_run: bool = False) -> None:
    # Locate project root (parent of scripts/)
    project_root = Path(__file__).parent.parent

    env = load_env(project_root)
    supabase_url = env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    supabase_key = env.get("SUPABASE_KEY") or env.get("VITE_SUPABASE_ANON_KEY")

    if not supabase_url or not supabase_key:
        print("ERROR: VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY not found in .env or environment", file=sys.stderr)
        sys.exit(1)

    client = SupabaseClient(supabase_url, supabase_key)

    print(f"Loading CSV: {csv_path}")
    rows = load_csv(csv_path)
    print(f"  {len(rows):,} rows loaded")

    if not rows:
        print("Nothing to import.")
        return

    # Collect unique bank_ids in this CSV
    bank_ids = list({r["bank_id"] for r in rows})
    print(f"  {len(bank_ids):,} unique bank_ids")

    # Step 1: Delete existing rows for these bank_ids
    print(f"\nStep 1: Deleting existing staging rows for {len(bank_ids)} bank_ids...")
    deleted = client.delete_by_bank_ids(STAGING_TABLE, bank_ids, dry_run=dry_run)
    print(f"  Deleted: {deleted:,} rows")

    # Step 2: Insert new rows
    print(f"\nStep 2: Inserting {len(rows):,} rows into {STAGING_TABLE}...")
    inserted = client.insert_rows(STAGING_TABLE, rows, dry_run=dry_run)
    print(f"  Inserted: {inserted:,} rows")

    if not dry_run:
        # Verify final count
        total = client.count(STAGING_TABLE)
        print(f"\nVerification: {STAGING_TABLE} now has {total:,} rows")

    print("\nImport complete.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Import blood stock CSV into blood_stock_import_staging")
    parser.add_argument("--csv", required=True, help="Path to the blood stock CSV file")
    parser.add_argument("--dry-run", action="store_true", default=False,
                        help="Show what would happen without making DB changes")
    args = parser.parse_args()

    run_import(Path(args.csv), dry_run=args.dry_run)


if __name__ == "__main__":
    main()
