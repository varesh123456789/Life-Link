"""
Blood Stock Staging Importer (Safe Staging-Buffer Architecture)
==============================================================
Reads a blood stock CSV (produced by scrape_national_stock.py or any conforming
scraper) and safely loads it via a persistent shadow staging buffer:

  CSV -> Validation -> blood_stock_staging_buffer -> Buffer Validation -> promote_staging_buffer() -> blood_stock_import_staging

CRITICAL SAFETY GUARANTEE:
  blood_stock_import_staging remains completely untouched until atomic promotion.
  Zero DELETE or TRUNCATE operations are performed against live staging by this script.
  All mutations to live staging occur exclusively inside the atomic PostgreSQL RPC
  `promote_staging_buffer()`, which enforces an absolute non-bypassable floor of 75,000 rows.

Credential Requirements:
  SUPABASE_SERVICE_ROLE_KEY is strictly required.
  Anonymous / client keys (VITE_SUPABASE_ANON_KEY) are rejected with non-zero exit.
"""

from __future__ import annotations

import argparse
import base64
import csv
import json
import os
import re
import sys
import time
from pathlib import Path
from typing import Any

import requests

# --- Config & Defaults ---------------------------------------------------------
DEFAULT_BATCH_SIZE = 1000      # rows per batch upload to buffer
MAX_RETRIES = 3
RETRY_DELAY = 2.0              # seconds between retries

BUFFER_TABLE = "blood_stock_staging_buffer"
LIVE_STAGING_TABLE = "blood_stock_import_staging"
PROMOTION_RPC = "promote_staging_buffer"

DEFAULT_MIN_PROMOTION_ROWS = 75000
DEFAULT_MIN_BANKS = 3000
DEFAULT_MIN_STATES = 30

BANK_ID_REGEX = re.compile(r"^bank_[0-9a-f]{16}$")
VALID_CANONICAL_BLOOD_GROUPS = {
    "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Oh+", "Oh-"
}

# Expected CSV columns
REQUIRED_COLS = {
    "bank_id", "state", "bank_name", "component",
    "blood_group", "blood_group_canonical", "stock_count",
}

OPTIONAL_COLS = {
    "address", "phone", "email", "category", "bank_type",
    "last_updated", "scraped_at",
}

ALL_COLS = list(REQUIRED_COLS | OPTIONAL_COLS)


# --- Credential & Environment Helpers ------------------------------------------

def load_env(root: Path) -> dict[str, str]:
    """Load configuration from .env and OS environment."""
    env = {}
    env_file = root / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, _, v = line.partition("=")
            env[k.strip()] = v.strip()
    env.update(os.environ)
    return env


def parse_jwt_claims(token: str) -> dict[str, Any]:
    """Extract claims from a JWT without external cryptographic libraries."""
    try:
        parts = token.split(".")
        if len(parts) != 3:
            return {}
        payload_b64 = parts[1]
        rem = len(payload_b64) % 4
        if rem > 0:
            payload_b64 += "=" * (4 - rem)
        decoded = base64.urlsafe_b64decode(payload_b64)
        return json.loads(decoded)
    except Exception:
        return {}


def get_service_role_credentials(project_root: Path, dry_run: bool = False) -> tuple[str, str]:
    """
    Retrieve and validate Supabase service_role credentials.
    For live imports (dry_run=False):
      Fails immediately if credentials are missing or role is not 'service_role'.
      Never falls back to anon credentials.
    For simulation (dry_run=True):
      Permits dry-run simulation if service-role key is not locally set.
    """
    env = load_env(project_root)
    url = env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    if not url:
        print("ERROR: SUPABASE_URL / VITE_SUPABASE_URL not configured.", file=sys.stderr)
        sys.exit(1)

    key = env.get("SUPABASE_SERVICE_ROLE_KEY")
    if not key:
        if dry_run:
            print("  [DRY-RUN] SUPABASE_SERVICE_ROLE_KEY not set locally. Simulating service_role execution for dry run.")
            return url.rstrip("/"), "simulated_service_role_key"
        print(
            "ERROR: SUPABASE_SERVICE_ROLE_KEY is required for staging import.\n"
            "Anonymous keys (VITE_SUPABASE_ANON_KEY / SUPABASE_KEY) are rejected.\n"
            "Staging import aborted. Live staging table remains untouched.",
            file=sys.stderr,
        )
        sys.exit(1)

    # Supabase uses two formats:
    # 1. New API Keys (2025+): prefixed with 'sb_secret_' or 'sb_publishable_'
    # 2. Legacy JWT tokens: 3 base64 parts separated by '.' with payload containing {"role": "service_role"}
    if (key or "").startswith("sb_secret_"):
        # Valid Supabase secret key format
        return url.rstrip("/"), key
    elif (key or "").startswith("sb_publishable_"):
        if dry_run:
            print("  [DRY-RUN] Key is publishable key (sb_publishable_). Simulating service_role execution for dry run.")
            return url.rstrip("/"), "simulated_service_role_key"
        print(
            "ERROR: SUPABASE_SERVICE_ROLE_KEY is configured with a publishable key (sb_publishable_).\n"
            "A secret key (sb_secret_... or legacy service_role JWT) is strictly required for buffer promotion.\n"
            "Staging import aborted. Live staging table remains untouched.",
            file=sys.stderr,
        )
        sys.exit(1)

    claims = parse_jwt_claims(key)
    role = claims.get("role")
    if role != "service_role":
        if dry_run:
            print(f"  [DRY-RUN] Key has role '{role}'. Simulating service_role execution for dry run.")
            return url.rstrip("/"), "simulated_service_role_key"
        print(
            f"ERROR: SUPABASE_SERVICE_ROLE_KEY contains invalid role: '{role}'.\n"
            "Expected 'service_role' (or 'sb_secret_...' format). Anonymous or client keys are prohibited for buffer promotion.\n"
            "Staging import aborted. Live staging table remains untouched.",
            file=sys.stderr,
        )
        sys.exit(1)

    return url.rstrip("/"), key


# --- Supabase REST Buffer Client ------------------------------------------------

class SupabaseBufferClient:
    def __init__(self, url: str, service_role_key: str):
        self.url = url.rstrip("/")
        self.headers = {
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        }

    def _rest_url(self, table: str) -> str:
        return f"{self.url}/rest/v1/{table}"

    def _rpc_url(self, function_name: str) -> str:
        return f"{self.url}/rest/v1/rpc/{function_name}"

    def clear_buffer(self, dry_run: bool = False) -> None:
        """Clear all rows from blood_stock_staging_buffer."""
        if dry_run:
            print(f"  [DRY-RUN] Would clear {BUFFER_TABLE}")
            return

        url = f"{self._rest_url(BUFFER_TABLE)}?bank_id=not.is.null"
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                r = requests.delete(url, headers=self.headers, timeout=60)
                if r.status_code in (200, 204):
                    print(f"  Cleared buffer table ({BUFFER_TABLE}).")
                    return
                print(f"  WARNING: Clear buffer returned {r.status_code}: {r.text[:200]}", file=sys.stderr)
            except requests.RequestException as e:
                if attempt == MAX_RETRIES:
                    raise RuntimeError(f"Failed to clear {BUFFER_TABLE} after {MAX_RETRIES} attempts: {e}")
                print(f"  Retry clear {attempt}/{MAX_RETRIES} after error: {e}", file=sys.stderr)
                time.sleep(RETRY_DELAY * attempt)
        raise RuntimeError(f"Failed to clear {BUFFER_TABLE}: status {r.status_code}")

    def insert_buffer_batches(self, rows: list[dict], batch_size: int = DEFAULT_BATCH_SIZE, dry_run: bool = False) -> int:
        """
        Upload rows in batches to blood_stock_staging_buffer.
        If any batch fails, raises an error immediately without proceeding to promotion.
        """
        if dry_run:
            print(f"  [DRY-RUN] Would insert {len(rows):,} rows into {BUFFER_TABLE} in batches of {batch_size}")
            return len(rows)

        total_rows = len(rows)
        inserted = 0
        url = self._rest_url(BUFFER_TABLE)

        for i in range(0, total_rows, batch_size):
            batch = rows[i:i + batch_size]
            batch_num = (i // batch_size) + 1
            total_batches = (total_rows + batch_size - 1) // batch_size

            success = False
            last_err = ""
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
                        success = True
                        if batch_num % 10 == 0 or batch_num == total_batches:
                            print(f"  Buffer batch {batch_num}/{total_batches}: {inserted:,}/{total_rows:,} rows uploaded", flush=True)
                        break
                    else:
                        last_err = f"HTTP {r.status_code} - {r.text[:300]}"
                        print(f"  Batch {batch_num} attempt {attempt} failed: {last_err}", file=sys.stderr)
                except requests.RequestException as e:
                    last_err = str(e)
                    print(f"  Batch {batch_num} attempt {attempt} exception: {e}", file=sys.stderr)

                if attempt < MAX_RETRIES:
                    time.sleep(RETRY_DELAY * attempt)

            if not success:
                raise RuntimeError(
                    f"CRITICAL: Failed to upload batch {batch_num}/{total_batches} to {BUFFER_TABLE}: {last_err}.\n"
                    "Buffer upload aborted. Promotion will NOT be executed. Live staging remains 100% untouched."
                )

        return inserted

    def count(self, table: str) -> int:
        """Return exact count of rows in table."""
        headers = dict(self.headers)
        headers["Prefer"] = "count=exact"
        r = requests.get(
            f"{self._rest_url(table)}?select=*&limit=1",
            headers=headers,
            timeout=20,
        )
        if r.status_code not in (200, 206):
            raise RuntimeError(f"Count request on {table} failed with status {r.status_code}: {r.text[:200]}")
        cr = r.headers.get("content-range", "")
        if "/" in cr:
            total_str = cr.split("/")[1].strip()
            if total_str.isdigit():
                return int(total_str)
        return -1

    def _wait_for_inflight_promotion(
        self,
        min_expected_rows: int,
        max_wait_s: int = 150,
        poll_interval_s: int = 10,
    ) -> dict[str, Any] | None:
        """
        Poll buffer & live staging after an HTTP 502/504/ReadTimeout on promotion RPC.
        Supabase's API gateway times out around 60s, while Postgres continues running
        the promotion transaction (up to its 180s statement_timeout). Firing a second
        RPC immediately causes a lock collision (55P03). Polling avoids that collision
        and detects when the in-flight transaction commits.
        """
        print(
            f"  Gateway timed out while Postgres may still be committing promotion.\n"
            f"  Polling {BUFFER_TABLE} for up to {max_wait_s}s instead of colliding on locks...",
            flush=True,
        )
        deadline = time.monotonic() + max_wait_s
        while time.monotonic() < deadline:
            time.sleep(poll_interval_s)
            try:
                buf_count = self.count(BUFFER_TABLE)
                if buf_count == 0:
                    live_count = self.count(LIVE_STAGING_TABLE)
                    if live_count >= min_expected_rows:
                        print(
                            f"  [PASS] In-flight promotion committed in Postgres "
                            f"(buffer=0, live={live_count:,}).",
                            flush=True,
                        )
                        return {
                            "status": "SUCCESS",
                            "promoted_rows": live_count,
                            "recovered_from_gateway_timeout": True,
                        }
                print(f"  Still waiting for in-flight promotion (buffer={buf_count:,})...", flush=True)
            except Exception as poll_err:
                print(f"  Poll check during in-flight promotion: {poll_err}", flush=True)
        return None

    def promote_buffer(self, min_expected_rows: int, dry_run: bool = False) -> dict[str, Any]:
        """
        Execute atomic PostgreSQL promotion RPC `promote_staging_buffer`.
        Atomically replaces blood_stock_import_staging with blood_stock_staging_buffer.
        """
        if dry_run:
            print(f"  [DRY-RUN] Would call RPC {PROMOTION_RPC}(min_expected_rows={min_expected_rows:,})")
            return {"status": "SUCCESS", "promoted_rows": min_expected_rows, "dry_run": True}

        url = self._rpc_url(PROMOTION_RPC)
        payload = {"min_expected_rows": min_expected_rows}
        headers = dict(self.headers)
        headers["Prefer"] = "return=representation"

        last_status = None
        for attempt in range(1, MAX_RETRIES + 1):
            try:
                r = requests.post(url, headers=headers, json=payload, timeout=180)
                last_status = r.status_code
                if r.status_code == 200:
                    return r.json()
                elif r.status_code in (502, 504):
                    print(f"  WARNING: Promotion RPC attempt {attempt} returned {r.status_code}: {r.text[:200]}", file=sys.stderr)
                    recovered = self._wait_for_inflight_promotion(min_expected_rows)
                    if recovered is not None:
                        return recovered
                elif r.status_code in (400, 403):
                    # Promotion rejection or permission error
                    raise RuntimeError(f"Promotion RPC failed ({r.status_code}): {r.text}")
                elif r.status_code == 500:
                    # 55P03 = lock_timeout while a concurrent query/session held a lock.
                    # Wait briefly and retry unless this is the final attempt.
                    if "55P03" in r.text and attempt < MAX_RETRIES:
                        print(
                            f"  WARNING: Promotion RPC attempt {attempt} hit lock timeout (55P03). "
                            f"Waiting 15s before retry...",
                            file=sys.stderr,
                        )
                        time.sleep(15)
                        continue
                    raise RuntimeError(f"Promotion RPC failed ({r.status_code}): {r.text}")
                else:
                    print(f"  WARNING: Promotion RPC attempt {attempt} returned {r.status_code}: {r.text[:200]}", file=sys.stderr)
            except requests.ReadTimeout as e:
                print(f"  WARNING: Promotion RPC attempt {attempt} read-timed out: {e}", file=sys.stderr)
                recovered = self._wait_for_inflight_promotion(min_expected_rows)
                if recovered is not None:
                    return recovered
            except requests.RequestException as e:
                if attempt == MAX_RETRIES:
                    raise RuntimeError(f"Promotion RPC failed after {MAX_RETRIES} attempts: {e}")
                print(f"  Retry promotion RPC {attempt}/{MAX_RETRIES}: {e}", file=sys.stderr)
                time.sleep(RETRY_DELAY * attempt)

        raise RuntimeError(f"Promotion RPC returned unexpected response: status {last_status}")

    def refresh_mapping(self, dry_run: bool = False) -> dict[str, Any] | None:
        """
        Execute `refresh_stock_bank_mapping` RPC as a separate post-promotion step
        so it never holds an ACCESS EXCLUSIVE lock on blood_stock_import_staging
        or pushes promote_staging_buffer past the API gateway timeout.
        """
        if dry_run:
            print("  [DRY-RUN] Would call RPC refresh_stock_bank_mapping()")
            return {"status": "SUCCESS", "dry_run": True}

        url = self._rpc_url("refresh_stock_bank_mapping")
        headers = dict(self.headers)
        headers["Prefer"] = "return=representation"
        try:
            r = requests.post(url, headers=headers, json={}, timeout=180)
            if r.status_code == 200:
                return r.json()
            print(
                f"  WARNING: refresh_stock_bank_mapping returned HTTP {r.status_code}: {r.text[:200]}",
                file=sys.stderr,
            )
        except requests.RequestException as e:
            print(f"  WARNING: refresh_stock_bank_mapping request failed: {e}", file=sys.stderr)
        return None


# --- CSV Loading & Structural Validation ---------------------------------------

def load_csv(path: Path) -> list[dict]:
    """Load and perform schema validation on CSV before any DB action."""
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

            try:
                stock_count = int(str(row.get("stock_count", 0)).strip() or "0")
            except ValueError:
                stock_count = 0

            clean = {k: row.get(k, "") for k in ALL_COLS}
            clean["bank_id"] = bank_id
            clean["stock_count"] = stock_count
            rows.append(clean)

    return rows


def validate_buffer_safety(
    rows: list[dict],
    min_rows: int,
    min_banks: int,
    min_states: int,
    dry_run: bool = False,
) -> None:
    """
    Perform pre-promotion safety checks against the loaded rows.
    Must satisfy structural invariants before requesting database promotion.
    """
    if not dry_run:
        if len(rows) < min_rows:
            raise ValueError(
                f"Buffer safety check failed: {len(rows):,} rows is below the required threshold of {min_rows:,}."
            )

        unique_banks = {r["bank_id"] for r in rows}
        if len(unique_banks) < min_banks:
            raise ValueError(
                f"Buffer safety check failed: {len(unique_banks):,} unique banks is below required threshold of {min_banks:,}."
            )

        unique_states = {r["state"] for r in rows if r.get("state")}
        if len(unique_states) < min_states:
            raise ValueError(
                f"Buffer safety check failed: {len(unique_states)} states covered is below required threshold of {min_states}."
            )
    else:
        if len(rows) < min_rows:
            print(f"  [DRY-RUN] Dataset has {len(rows):,} rows (simulation mode: national {min_rows:,} threshold bypassed).")

    # Validate canonical groups & stock count integrity on a sample (always active)
    sample = rows[:1000]
    for r in sample:
        if not BANK_ID_REGEX.match(r["bank_id"]):
            raise ValueError(f"Malformed bank_id in dataset: {r['bank_id']}")
        if r["blood_group_canonical"] not in VALID_CANONICAL_BLOOD_GROUPS:
            raise ValueError(f"Invalid blood_group_canonical in dataset: {r['blood_group_canonical']}")
        if r["stock_count"] < 0:
            raise ValueError(f"Negative stock count in dataset: {r['stock_count']}")


# --- Main Importer Pipeline ----------------------------------------------------

def run_import(
    csv_path: Path,
    dry_run: bool = False,
    batch_size: int = DEFAULT_BATCH_SIZE,
    min_rows: int = DEFAULT_MIN_PROMOTION_ROWS,
    min_banks: int = DEFAULT_MIN_BANKS,
    min_states: int = DEFAULT_MIN_STATES,
) -> None:
    project_root = Path(__file__).parent.parent

    # 1. Require service_role credentials before any DB contact
    print("\n--- Credential Verification ---")
    supabase_url, service_role_key = get_service_role_credentials(project_root, dry_run=dry_run)
    if not dry_run:
        print("  [PASS] SUPABASE_SERVICE_ROLE_KEY verified (role: service_role).")
        # Live pre-flight: confirm the key actually authenticates against Supabase
        # before spending time loading 300k+ rows into memory.
        print("  Verifying key against live Supabase API...")
        try:
            probe_headers = {
                "apikey": service_role_key,
                "Authorization": f"Bearer {service_role_key}",
                "Prefer": "count=exact",
            }
            probe_url = f"{supabase_url}/rest/v1/{BUFFER_TABLE}?select=bank_id&limit=1"
            probe_r = requests.get(probe_url, headers=probe_headers, timeout=15)
            if probe_r.status_code in (401, 403):
                print(
                    f"\nERROR: Supabase API rejected the SUPABASE_SERVICE_ROLE_KEY "
                    f"(HTTP {probe_r.status_code}).\n"
                    "The key stored in GitHub secrets is likely stale or was rotated.\n"
                    "Fix:\n"
                    "  1. Go to Supabase Dashboard → your project → Settings → API\n"
                    "  2. Copy the current 'service_role' secret key\n"
                    "  3. Update the SUPABASE_SERVICE_ROLE_KEY secret in:\n"
                    "     GitHub repo → Settings → Secrets and variables → Actions\n"
                    "Live staging remains 100% untouched.",
                    file=sys.stderr,
                )
                sys.exit(1)
            print(f"  [PASS] Live API authentication confirmed (HTTP {probe_r.status_code}).")
        except requests.RequestException as e:
            print(f"  WARNING: Pre-flight probe failed with network error: {e}. Continuing anyway.", file=sys.stderr)

    # 2. Load CSV and validate structure
    print(f"\n--- Loading Scraped CSV ---")
    print(f"  Target: {csv_path}")
    rows = load_csv(csv_path)
    total_rows = len(rows)
    print(f"  Loaded {total_rows:,} rows from CSV.")

    if total_rows == 0:
        print("ERROR: Scraped dataset is completely empty (0 rows). Import aborted.", file=sys.stderr)
        sys.exit(1)

    # 3. Buffer safety validation
    print(f"\n--- Pre-Upload Safety Checks ---")
    validate_buffer_safety(rows, min_rows=min_rows, min_banks=min_banks, min_states=min_states, dry_run=dry_run)
    print(f"  [PASS] Safety checks passed: {total_rows:,} rows, {len({r['bank_id'] for r in rows}):,} banks, {len({r['state'] for r in rows}):,} states.")

    client = SupabaseBufferClient(supabase_url, service_role_key)

    # 4. Prepare shadow buffer table
    print(f"\n--- Preparing Shadow Buffer ({BUFFER_TABLE}) ---")
    client.clear_buffer(dry_run=dry_run)

    # 5. Upload rows to buffer in batches
    print(f"\n--- Uploading Batches to Buffer ---")
    uploaded = client.insert_buffer_batches(rows, batch_size=batch_size, dry_run=dry_run)
    print(f"  Successfully loaded {uploaded:,} rows into {BUFFER_TABLE}.")

    # 6. Verify buffer row count
    if not dry_run:
        print(f"\n--- Verifying Buffer Count ---")
        buffer_count = client.count(BUFFER_TABLE)
        print(f"  Buffer count in DB: {buffer_count:,}")
        if buffer_count != total_rows:
            raise RuntimeError(
                f"Buffer row count mismatch: uploaded {total_rows:,} but DB reports {buffer_count:,}.\n"
                "Promotion aborted. Live staging table remains untouched."
            )
        if buffer_count < min_rows:
            raise RuntimeError(
                f"Buffer count {buffer_count:,} is below promotion threshold {min_rows:,}.\n"
                "Promotion aborted. Live staging table remains untouched."
            )
        print("  [PASS] Buffer row count verified.")

    # 7. Execute atomic promotion
    print(f"\n--- Executing Atomic Promotion ({PROMOTION_RPC}) ---")
    promo_result = client.promote_buffer(min_expected_rows=min_rows, dry_run=dry_run)
    print(f"  Promotion result: {promo_result}")

    # 8. Verify live staging post-promotion
    if not dry_run:
        print(f"\n--- Post-Promotion Live Staging Verification ---")
        live_count = client.count(LIVE_STAGING_TABLE)
        print(f"  Live staging row count: {live_count:,}")
        if live_count < min_rows:
            raise RuntimeError(
                f"Live staging verification failed: count {live_count:,} is below minimum {min_rows:,}."
            )
        print("  [PASS] Live staging successfully populated and verified.")

    # 9. Refresh stock_bank_mapping separately if not already done inside promote_staging_buffer
    if not dry_run and not (isinstance(promo_result, dict) and "mapped_banks" in promo_result):
        print(f"\n--- Refreshing Stock Bank Mapping (refresh_stock_bank_mapping) ---")
        map_result = client.refresh_mapping(dry_run=dry_run)
        if map_result is not None:
            print(f"  [PASS] Stock bank mapping refreshed: {map_result}")
        else:
            print("  WARNING: Mapping refresh did not complete cleanly; live staging stock is still updated.")

    print(f"\n{'='*68}")
    print(f"STAGING IMPORT AND PROMOTION COMPLETED SUCCESSFULLY")
    print(f"{'='*68}\n")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Import blood stock CSV into blood_stock_staging_buffer and atomically promote to blood_stock_import_staging"
    )
    parser.add_argument("--csv", required=True, help="Path to the blood stock CSV file")
    parser.add_argument("--dry-run", action="store_true", default=False,
                        help="Simulate upload and promotion without mutating database")
    parser.add_argument("--batch-size", type=int, default=DEFAULT_BATCH_SIZE,
                        help=f"Upload batch size (default: {DEFAULT_BATCH_SIZE})")
    parser.add_argument("--min-rows", type=int, default=DEFAULT_MIN_PROMOTION_ROWS,
                        help=f"Minimum rows required for promotion (default: {DEFAULT_MIN_PROMOTION_ROWS})")
    parser.add_argument("--min-banks", type=int, default=DEFAULT_MIN_BANKS,
                        help=f"Minimum banks required (default: {DEFAULT_MIN_BANKS})")
    parser.add_argument("--min-states", type=int, default=DEFAULT_MIN_STATES,
                        help=f"Minimum states required (default: {DEFAULT_MIN_STATES})")
    args = parser.parse_args()

    try:
        run_import(
            csv_path=Path(args.csv),
            dry_run=args.dry_run,
            batch_size=args.batch_size,
            min_rows=args.min_rows,
            min_banks=args.min_banks,
            min_states=args.min_states,
        )
    except RuntimeError as exc:
        print(f"\n{'='*68}", file=sys.stderr)
        print("IMPORT FAILED — UNHANDLED RUNTIME ERROR", file=sys.stderr)
        print(f"{'='*68}", file=sys.stderr)
        print(str(exc), file=sys.stderr)
        print(f"{'='*68}", file=sys.stderr)
        hint = str(exc).lower()
        if "401" in hint or "403" in hint or "unauthorized" in hint or "jwt" in hint or "invalid api key" in hint:
            print(
                "\nHINT: The Supabase API returned an authentication error.\n"
                "The SUPABASE_SERVICE_ROLE_KEY secret is likely stale or was rotated.\n"
                "Fix: Go to Supabase Dashboard → Project Settings → API → copy the\n"
                "current 'service_role' key → update the GitHub secret.",
                file=sys.stderr,
            )
        sys.exit(1)
    except Exception as exc:
        print(f"\nUNEXPECTED IMPORTER ERROR: {exc}", file=sys.stderr)
        sys.exit(1)


if __name__ == "__main__":
    main()
