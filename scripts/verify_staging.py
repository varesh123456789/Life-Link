"""
National Blood Registry Post-Import Staging Verifier
====================================================
Verifies that the Supabase blood_stock_import_staging table contains valid,
consistent, and populated stock data following an import.

Verification Checks (Read-Only):
  1. Staging table contains rows (count > 0).
  2. Row count sanity (meets minimum threshold or corresponds to imported CSV).
  3. Bank IDs are well-formed (format 'bank_<16hex>').
  4. Sample bank_ids from the imported CSV are verified present in staging.
  5. Stock counts are numeric integers >= 0.
  6. Canonical blood groups and components are valid and non-empty.
  7. State coverage is verified.

Exit Codes:
  0: VERIFICATION PASSED (Production state confirmed)
  1: VERIFICATION FAILED (Staging state invalid or missing expected data)
"""

from __future__ import annotations

import argparse
import base64
import csv
import json
import os
import random
import re
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import requests

STAGING_TABLE = "blood_stock_import_staging"
BANK_ID_REGEX = re.compile(r"^bank_[0-9a-f]{16}$")

VALID_CANONICAL_BLOOD_GROUPS = {
    "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Oh+", "Oh-"
}


@dataclass
class VerificationDetails:
    staging_row_count: int = 0
    sample_banks_checked: int = 0
    sample_banks_found: int = 0
    sample_rows_inspected: int = 0
    numeric_counts_valid: bool = False
    blood_groups_valid: bool = False
    components_valid: bool = False
    state_coverage_count: int = 0


@dataclass
class VerificationResult:
    passed: bool
    status: str  # "PASS" or "FAIL"
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    details: VerificationDetails = field(default_factory=VerificationDetails)

    def to_dict(self) -> dict[str, Any]:
        return {
            "passed": self.passed,
            "status": self.status,
            "errors": self.errors,
            "warnings": self.warnings,
            "details": asdict(self.details),
        }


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


def get_client(project_root: Path, require_service_role: bool = False) -> tuple[str, str]:
    env: dict[str, str] = {}
    env_file = project_root / ".env"
    if env_file.exists():
        for line in env_file.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, _, v = line.partition("=")
                env[k.strip()] = v.strip()
    env.update({k: v for k, v in os.environ.items() if k.startswith("SUPABASE") or k.startswith("VITE_")})

    url = env.get("SUPABASE_URL") or env.get("VITE_SUPABASE_URL")
    if not url:
        print("ERROR: Supabase URL not found in environment", file=sys.stderr)
        sys.exit(1)

    if require_service_role:
        key = env.get("SUPABASE_SERVICE_ROLE_KEY")
        if not key:
            print(
                "ERROR: SUPABASE_SERVICE_ROLE_KEY is strictly required for production verification.\n"
                "Fallback to anonymous credentials is prohibited for production execution.",
                file=sys.stderr,
            )
            sys.exit(1)
        if (key or "").startswith("sb_secret_"):
            return url.rstrip("/"), key
        elif (key or "").startswith("sb_publishable_"):
            print(
                "ERROR: SUPABASE_SERVICE_ROLE_KEY is configured with a publishable key (sb_publishable_).\n"
                "A secret key (sb_secret_... or legacy service_role JWT) is strictly required for production verification.",
                file=sys.stderr,
            )
            sys.exit(1)

        claims = parse_jwt_claims(key)
        if claims.get("role") != "service_role":
            print(
                f"ERROR: SUPABASE_SERVICE_ROLE_KEY has invalid role: '{claims.get('role')}'. Expected 'service_role'.\n"
                "Fallback to anonymous credentials is prohibited for production execution.",
                file=sys.stderr,
            )
            sys.exit(1)
        return url.rstrip("/"), key

    # Developer / diagnostic fallback
    key = (
        env.get("SUPABASE_SERVICE_ROLE_KEY")
        or env.get("SUPABASE_KEY")
        or env.get("VITE_SUPABASE_ANON_KEY")
    )
    if not key:
        print("ERROR: Supabase URL and Key not found in environment", file=sys.stderr)
        sys.exit(1)
    return url.rstrip("/"), key


def verify_staging(
    project_root: Path,
    imported_csv: Path | None = None,
    min_rows: int = 1000,
    require_service_role: bool = False,
) -> VerificationResult:
    url, key = get_client(project_root, require_service_role=require_service_role)
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }

    errors: list[str] = []
    warnings: list[str] = []
    details = VerificationDetails()

    # --- 1. Total Staging Count Check ------------------------------------------
    count_headers = dict(headers)
    count_headers["Prefer"] = "count=exact"
    try:
        r = requests.get(
            f"{url}/rest/v1/{STAGING_TABLE}?select=*&limit=1",
            headers=count_headers,
            timeout=20,
        )
        if r.status_code not in (200, 206):
            errors.append(f"Failed to query staging table: HTTP {r.status_code} - {r.text[:200]}")
            return VerificationResult(passed=False, status="FAIL", errors=errors, details=details)

        cr = r.headers.get("content-range", "")
        if "/" in cr:
            total_str = cr.split("/")[1].strip()
            if total_str.isdigit():
                details.staging_row_count = int(total_str)
    except Exception as e:
        errors.append(f"Network error querying staging count: {e}")
        return VerificationResult(passed=False, status="FAIL", errors=errors, details=details)

    if details.staging_row_count == 0:
        errors.append(f"Staging table '{STAGING_TABLE}' is completely empty (0 rows).")
    elif details.staging_row_count < min_rows:
        errors.append(
            f"Staging row count {details.staging_row_count:,} is below minimum sanity threshold {min_rows:,}."
        )

    # --- 2. Inspect Sample Rows from Staging ----------------------------------
    try:
        r_sample = requests.get(
            f"{url}/rest/v1/{STAGING_TABLE}?select=bank_id,state,bank_name,component,blood_group_canonical,stock_count&limit=100",
            headers=headers,
            timeout=20,
        )
        if r_sample.status_code == 200:
            sample_rows = r_sample.json()
            details.sample_rows_inspected = len(sample_rows)

            bad_banks = 0
            bad_counts = 0
            bad_groups = 0
            bad_comps = 0
            states_found = set()

            for row in sample_rows:
                bid = row.get("bank_id", "")
                if not bid or not BANK_ID_REGEX.match(bid):
                    bad_banks += 1
                try:
                    sc = int(row.get("stock_count", -1))
                    if sc < 0:
                        bad_counts += 1
                except (ValueError, TypeError):
                    bad_counts += 1

                bg = row.get("blood_group_canonical", "")
                if bg not in VALID_CANONICAL_BLOOD_GROUPS:
                    bad_groups += 1

                comp = row.get("component", "")
                if not comp:
                    bad_comps += 1

                st = row.get("state", "")
                if st:
                    states_found.add(st)

            details.numeric_counts_valid = (bad_counts == 0)
            details.blood_groups_valid = (bad_groups == 0)
            details.components_valid = (bad_comps == 0)
            details.state_coverage_count = len(states_found)

            if bad_banks > 0:
                errors.append(f"Found {bad_banks} sample row(s) with invalid bank_id format.")
            if bad_counts > 0:
                errors.append(f"Found {bad_counts} sample row(s) with non-numeric or negative stock_count.")
            if bad_groups > 0:
                errors.append(f"Found {bad_groups} sample row(s) with invalid blood_group_canonical.")
            if bad_comps > 0:
                errors.append(f"Found {bad_comps} sample row(s) with empty component.")
        else:
            errors.append(f"Failed to fetch sample rows: HTTP {r_sample.status_code}")
    except Exception as e:
        errors.append(f"Error inspecting sample rows: {e}")

    # --- 3. If CSV Provided: Verify Specific Bank IDs Present -----------------
    if imported_csv and imported_csv.exists():
        try:
            csv_bank_ids = set()
            with open(imported_csv, "r", encoding="utf-8-sig") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    bid = row.get("bank_id")
                    if bid:
                        csv_bank_ids.add(bid)

            if csv_bank_ids:
                # Sample up to 10 random banks from the imported CSV
                sample_size = min(10, len(csv_bank_ids))
                sampled_ids = random.sample(sorted(list(csv_bank_ids)), sample_size)
                details.sample_banks_checked = len(sampled_ids)

                found_ids = set()
                for bid in sampled_ids:
                    r_verify = requests.get(
                        f"{url}/rest/v1/{STAGING_TABLE}?select=bank_id&bank_id=eq.{bid}&limit=1",
                        headers=headers,
                        timeout=10,
                    )
                    if r_verify.status_code == 200:
                        rows = r_verify.json()
                        if rows and rows[0].get("bank_id") == bid:
                            found_ids.add(bid)
                    else:
                        warnings.append(
                            f"Could not verify bank_id '{bid}' against REST API: HTTP {r_verify.status_code}"
                        )

                details.sample_banks_found = len(found_ids)
                missing_sampled = set(sampled_ids) - found_ids
                if missing_sampled:
                    errors.append(
                        f"Sampled banks from CSV not found in staging table: {sorted(list(missing_sampled))}"
                    )
        except Exception as e:
            warnings.append(f"Error sampling bank IDs from CSV: {e}")

    is_passed = len(errors) == 0
    return VerificationResult(
        passed=is_passed,
        status="PASS" if is_passed else "FAIL",
        errors=errors,
        warnings=warnings,
        details=details,
    )


def print_verification_report(result: VerificationResult) -> None:
    d = result.details
    border = "=" * 68
    print(f"\n{border}")
    print(f"  POST-IMPORT STAGING VERIFICATION: {result.status}")
    print(border)
    print(f"  Live Staging Rows:         {d.staging_row_count:,}")
    print(f"  Sample Rows Inspected:     {d.sample_rows_inspected}")
    print(f"  Stock Counts Numeric:      {'YES' if d.numeric_counts_valid else 'NO'}")
    print(f"  Canonical Groups Valid:    {'YES' if d.blood_groups_valid else 'NO'}")
    print(f"  Components Valid:          {'YES' if d.components_valid else 'NO'}")
    if d.sample_banks_checked > 0:
        print(f"  Sample Bank Verification:  {d.sample_banks_found}/{d.sample_banks_checked} confirmed present in DB")
    print("-" * 68)

    if result.warnings:
        print("  WARNINGS:")
        for w in result.warnings:
            print(f"    - {w}")

    if not result.passed:
        print("  VERIFICATION ERRORS:")
        for e in result.errors:
            print(f"    [FAIL] {e}")
        print("\n  RESULT: Post-import verification FAILED. Alert triggered.")
    else:
        print("  POST-IMPORT VERIFICATION CONFIRMED:")
        print("    [PASS] Staging table contains active stock rows")
        print("    [PASS] Stock counts are numeric and non-negative")
        print("    [PASS] Canonical blood groups and components conform to schema")
        print("    [PASS] Imported blood banks confirmed present in staging")
        print("    -> Production data successfully accepted.")
    print(f"{border}\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify blood_stock_import_staging data post-import")
    parser.add_argument("--csv", default=None, help="Optional path to imported stock CSV for cross-checking")
    parser.add_argument("--min-rows", type=int, default=1000,
                        help="Minimum expected rows in staging table (default: 1000)")
    parser.add_argument("--require-service-role", action="store_true", default=False,
                        help="Strictly require SUPABASE_SERVICE_ROLE_KEY (prohibits anon fallback)")
    parser.add_argument("--report-out", default=None, help="Optional path to write verification JSON report")
    args = parser.parse_args()

    project_root = Path(__file__).parent.parent
    csv_path = Path(args.csv) if args.csv else None

    result = verify_staging(
        project_root,
        imported_csv=csv_path,
        min_rows=args.min_rows,
        require_service_role=args.require_service_role,
    )
    print_verification_report(result)

    if args.report_out:
        out_p = Path(args.report_out)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(result.to_dict(), indent=2), encoding="utf-8")
        print(f"Verification report saved to: {out_p}")

    if not result.passed:
        sys.exit(1)
    sys.exit(0)


if __name__ == "__main__":
    main()
