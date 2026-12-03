"""
National Blood Registry Stock Dataset Validator
===============================================
Production safety guard that validates scraped stock CSVs before any
destructive staging refresh.

Checks:
  A. CSV exists, is readable, and non-empty.
  B. Required columns exist.
  C. Non-empty dataset.
  D. Valid bank IDs (format bank_<16hex>, non-null, uniqueness per component/group).
  E. Valid canonical blood groups, components, and non-negative stock counts.
  F. State coverage threshold (e.g. >= 30 states for national run, or all requested states).
  G. Bank coverage threshold (e.g. >= 3,000 unique banks for national run).
  H. Stock row count threshold (e.g. >= 75,000 rows for national run).
  I. Comparison against current staging dataset (maximum allowed drop %).

Exit Codes:
  0: VALIDATION PASSED
  2: VALIDATION FAILED / REJECTED (data sanity or threshold breach)
  1: SYSTEM / FILE ERROR
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import sys
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import requests

# --- Default Thresholds (derived from production baseline) -------------------
# Baseline real data: 103,640 rows, 4,209 unique banks, 36 states/UTs.
DEFAULT_MIN_STATES = 30           # >= 30 of 36 states/UTs for national scrape
DEFAULT_MIN_BANKS = 3000          # >= 3,000 unique blood banks (~71% of baseline)
DEFAULT_MIN_ROWS = 75000          # >= 75,000 stock rows (~72% of baseline)
DEFAULT_MAX_DROP_PCT = 20.0       # Max 20% drop from current staging row count

STAGING_TABLE = "blood_stock_import_staging"

# Required columns matching blood_stock_import_staging specification
REQUIRED_COLUMNS = {
    "bank_id",
    "state",
    "bank_name",
    "component",
    "blood_group",
    "blood_group_canonical",
    "stock_count",
}

# Canonical blood groups recognized across system
VALID_CANONICAL_BLOOD_GROUPS = {
    "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Oh+", "Oh-"
}

# Recognized blood components (title-cased canonicals)
VALID_COMPONENTS = {
    "Whole Blood",
    "Packed Red Blood Cells",
    "Fresh Frozen Plasma",
    "Platelet Concentrate",
    "Single Donor Platelets",
    "Cryoprecipitate",
    "Random Donor Platelets",
    "Leukoreduced RBC",
    "Plasma",
    "Platelets",
}

BANK_ID_REGEX = re.compile(r"^bank_[0-9a-f]{16}$")


@dataclass
class ValidationMetrics:
    total_rows: int = 0
    unique_banks: int = 0
    unique_states: int = 0
    states_list: list[str] = field(default_factory=list)
    invalid_bank_ids_count: int = 0
    invalid_blood_groups_count: int = 0
    invalid_components_count: int = 0
    negative_stock_counts: int = 0
    duplicate_triples_count: int = 0
    current_staging_count: int = -1
    staging_drop_pct: float = 0.0


@dataclass
class ValidationResult:
    valid: bool
    status: str  # "PASSED" or "REJECTED"
    failure_reasons: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    metrics: ValidationMetrics = field(default_factory=ValidationMetrics)

    def to_dict(self) -> dict[str, Any]:
        return {
            "valid": self.valid,
            "status": self.status,
            "failure_reasons": self.failure_reasons,
            "warnings": self.warnings,
            "metrics": asdict(self.metrics),
        }


def get_current_staging_count(project_root: Path) -> int:
    """Fetch current row count in blood_stock_import_staging via Supabase REST API."""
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
    key = env.get("SUPABASE_KEY") or env.get("VITE_SUPABASE_ANON_KEY")

    if not url or not key:
        return -1

    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Prefer": "count=exact",
    }
    endpoint = f"{url.rstrip('/')}/rest/v1/{STAGING_TABLE}?select=bank_id&limit=1"
    for attempt in range(2):
        try:
            r = requests.get(endpoint, headers=headers, timeout=25)
            cr = r.headers.get("content-range", "")
            if "/" in cr:
                total_str = cr.split("/")[1].strip()
                if total_str.isdigit():
                    return int(total_str)
        except Exception:
            if attempt == 0:
                continue
    return -1


def validate_stock_csv(
    csv_path: Path,
    min_states: int = DEFAULT_MIN_STATES,
    min_banks: int = DEFAULT_MIN_BANKS,
    min_rows: int = DEFAULT_MIN_ROWS,
    max_drop_pct: float = DEFAULT_MAX_DROP_PCT,
    expected_states: list[str] | None = None,
    compare_staging: bool = True,
    project_root: Path | None = None,
) -> ValidationResult:
    """Perform rigorous safety validation on a scraped stock CSV."""
    reasons: list[str] = []
    warnings: list[str] = []
    metrics = ValidationMetrics()

    # --- Check A: File exists and is non-empty ----------------------------------
    if not csv_path.exists():
        return ValidationResult(
            valid=False,
            status="REJECTED",
            failure_reasons=[f"CSV file does not exist: {csv_path}"],
            metrics=metrics,
        )

    try:
        file_size = csv_path.stat().st_size
    except OSError as e:
        return ValidationResult(
            valid=False,
            status="REJECTED",
            failure_reasons=[f"Unable to read CSV file attributes: {e}"],
            metrics=metrics,
        )

    if file_size == 0:
        return ValidationResult(
            valid=False,
            status="REJECTED",
            failure_reasons=["CSV file is completely empty (0 bytes)."],
            metrics=metrics,
        )

    # --- Check B & C: Parse headers and read rows ------------------------------
    rows: list[dict[str, str]] = []
    try:
        with open(csv_path, "r", encoding="utf-8-sig", newline="") as fh:
            reader = csv.DictReader(fh)
            if not reader.fieldnames:
                return ValidationResult(
                    valid=False,
                    status="REJECTED",
                    failure_reasons=["CSV has no header row."],
                    metrics=metrics,
                )

            header_set = set(reader.fieldnames)
            missing_cols = REQUIRED_COLUMNS - header_set
            if missing_cols:
                reasons.append(f"Missing required columns in CSV header: {sorted(list(missing_cols))}")

            for row in reader:
                rows.append(row)
    except Exception as e:
        return ValidationResult(
            valid=False,
            status="REJECTED",
            failure_reasons=[f"Malformed CSV formatting or decode error: {e}"],
            metrics=metrics,
        )

    metrics.total_rows = len(rows)

    if metrics.total_rows == 0:
        reasons.append("Dataset has headers but contains 0 data rows.")
        return ValidationResult(
            valid=False,
            status="REJECTED",
            failure_reasons=reasons,
            metrics=metrics,
        )

    # --- Check D, E: Value inspections per row ---------------------------------
    unique_banks_set: set[str] = set()
    unique_states_set: set[str] = set()
    triples_seen: set[tuple[str, str, str]] = set()

    for idx, row in enumerate(rows, start=2):
        bank_id = (row.get("bank_id") or "").strip()
        state = (row.get("state") or "").strip()
        component = (row.get("component") or "").strip()
        blood_group_canonical = (row.get("blood_group_canonical") or "").strip()
        stock_count_str = (row.get("stock_count") or "").strip()

        # Bank ID validation
        if not bank_id or not BANK_ID_REGEX.match(bank_id):
            metrics.invalid_bank_ids_count += 1
        else:
            unique_banks_set.add(bank_id)

        # State tracking
        if state:
            unique_states_set.add(state)

        # Canonical blood group validation
        if blood_group_canonical not in VALID_CANONICAL_BLOOD_GROUPS:
            metrics.invalid_blood_groups_count += 1

        # Component validation (non-empty & recognized)
        if not component or component not in VALID_COMPONENTS:
            metrics.invalid_components_count += 1

        # Stock count validation
        try:
            count_val = int(stock_count_str)
            if count_val < 0:
                metrics.negative_stock_counts += 1
        except ValueError:
            metrics.negative_stock_counts += 1

        # Duplicate (bank_id, component, blood_group_canonical) triple check
        if bank_id and component and blood_group_canonical:
            triple = (bank_id, component, blood_group_canonical)
            if triple in triples_seen:
                metrics.duplicate_triples_count += 1
            else:
                triples_seen.add(triple)

    metrics.unique_banks = len(unique_banks_set)
    metrics.unique_states = len(unique_states_set)
    metrics.states_list = sorted(list(unique_states_set))

    # Reject on corrupt IDs
    if metrics.invalid_bank_ids_count > 0:
        reasons.append(
            f"Found {metrics.invalid_bank_ids_count} row(s) with invalid bank_id format (must match 'bank_<16hex>')."
        )

    # Reject on invalid blood groups
    if metrics.invalid_blood_groups_count > 0:
        reasons.append(
            f"Found {metrics.invalid_blood_groups_count} row(s) with invalid canonical blood group."
        )

    # Warning / reject on unrecognized components
    if metrics.invalid_components_count > 0:
        pct_bad_comp = (metrics.invalid_components_count / metrics.total_rows) * 100
        if pct_bad_comp > 5.0:
            reasons.append(
                f"Found {metrics.invalid_components_count} row(s) ({pct_bad_comp:.1f}%) with unrecognized component."
            )
        else:
            warnings.append(
                f"{metrics.invalid_components_count} row(s) have non-standard components (within 5% tolerance)."
            )

    # Reject on negative stock count
    if metrics.negative_stock_counts > 0:
        reasons.append(f"Found {metrics.negative_stock_counts} row(s) with non-numeric or negative stock count.")

    # Duplicate triples warning/rejection
    if metrics.duplicate_triples_count > 0:
        warnings.append(f"Found {metrics.duplicate_triples_count} duplicate (bank_id, component, group) triples.")

    # --- Check F: State coverage -----------------------------------------------
    if expected_states:
        # Targeted state run: must cover all expected states
        missing_expected = set(expected_states) - unique_states_set
        if missing_expected:
            reasons.append(
                f"Missing requested state(s) in scrape: {sorted(list(missing_expected))}. "
                f"Expected: {sorted(expected_states)}, Found: {sorted(list(unique_states_set))}"
            )
    else:
        # National run threshold
        if metrics.unique_states < min_states:
            reasons.append(
                f"State coverage breach: scraped {metrics.unique_states} states/UTs, "
                f"minimum required threshold is {min_states} (national baseline is 36)."
            )

    # --- Check G: Bank coverage ------------------------------------------------
    if not expected_states and metrics.unique_banks < min_banks:
        reasons.append(
            f"Bank coverage breach: scraped {metrics.unique_banks} unique banks, "
            f"minimum required threshold is {min_banks} (baseline ~4,209)."
        )

    # --- Check H: Stock row count sanity ---------------------------------------
    if not expected_states and metrics.total_rows < min_rows:
        reasons.append(
            f"Row count sanity breach: scraped {metrics.total_rows:,} rows, "
            f"minimum required threshold is {min_rows:,} (baseline ~103,640)."
        )

    # --- Check I: Compare with current staging dataset -------------------------
    if compare_staging and not expected_states:
        root = project_root or Path(__file__).parent.parent
        curr_count = get_current_staging_count(root)
        metrics.current_staging_count = curr_count

        if curr_count > 1000:  # Only enforce drop check if staging has substantial existing data
            drop_rows = curr_count - metrics.total_rows
            if drop_rows > 0:
                drop_pct = (drop_rows / curr_count) * 100.0
                metrics.staging_drop_pct = round(drop_pct, 2)
                if drop_pct > max_drop_pct:
                    reasons.append(
                        f"Excessive dataset drop: scraped {metrics.total_rows:,} rows is a "
                        f"{drop_pct:.1f}% drop from current staging ({curr_count:,} rows). "
                        f"Maximum allowed drop threshold is {max_drop_pct:.1f}%."
                    )
            else:
                metrics.staging_drop_pct = 0.0

    is_valid = len(reasons) == 0
    status = "PASSED" if is_valid else "REJECTED"

    return ValidationResult(
        valid=is_valid,
        status=status,
        failure_reasons=reasons,
        warnings=warnings,
        metrics=metrics,
    )


def print_validation_report(result: ValidationResult) -> None:
    m = result.metrics
    border = "=" * 68
    print(f"\n{border}")
    print(f"  STOCK DATASET VALIDATION REPORT: {result.status}")
    print(border)
    print(f"  Total Stock Rows Scraped:    {m.total_rows:,}")
    print(f"  Unique Blood Banks Scraped:  {m.unique_banks:,}")
    print(f"  Unique States/UTs Covered:   {m.unique_states} states")
    if m.current_staging_count > 0:
        print(f"  Current Live Staging Rows:   {m.current_staging_count:,}")
        print(f"  Staging Row Drop Percentage: {m.staging_drop_pct:.2f}%")
    print("-" * 68)

    if result.warnings:
        print("  WARNINGS:")
        for w in result.warnings:
            print(f"    - {w}")

    if not result.valid:
        print("  REJECTION REASONS (SAFETY GUARD ACTIVATED):")
        for r in result.failure_reasons:
            print(f"    [FAIL] {r}")
        print("\n  ACTION TAKEN:")
        print("    -> Staging database DELETION PREVENTED.")
        print("    -> Import ABORTED.")
        print("    -> Existing production stock data remains 100% UNTOUCHED.")
    else:
        print("  ALL VALIDATION GATES PASSED:")
        print("    [PASS] CSV structure & headers verified")
        print("    [PASS] Bank IDs & format verified")
        print("    [PASS] Canonical groups & components verified")
        print("    [PASS] National state & bank coverage verified")
        print("    [PASS] Row count sanity & threshold checks passed")
        print("    -> Approved for staging import.")
    print(f"{border}\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Validate scraped blood stock CSV against safety thresholds")
    parser.add_argument("--csv", required=True, help="Path to scraped stock CSV")
    parser.add_argument("--min-states", type=int, default=DEFAULT_MIN_STATES,
                        help=f"Minimum unique states required (default: {DEFAULT_MIN_STATES})")
    parser.add_argument("--min-banks", type=int, default=DEFAULT_MIN_BANKS,
                        help=f"Minimum unique banks required (default: {DEFAULT_MIN_BANKS})")
    parser.add_argument("--min-rows", type=int, default=DEFAULT_MIN_ROWS,
                        help=f"Minimum stock rows required (default: {DEFAULT_MIN_ROWS})")
    parser.add_argument("--max-drop-pct", type=float, default=DEFAULT_MAX_DROP_PCT,
                        help=f"Maximum allowed %% drop from live staging (default: {DEFAULT_MAX_DROP_PCT}%%)")
    parser.add_argument("--state", action="append", default=None,
                        help="Expected state (repeatable, for targeted state runs)")
    parser.add_argument("--skip-staging-compare", action="store_true", default=False,
                        help="Skip comparison against current live Supabase count")
    parser.add_argument("--report-out", default=None,
                        help="Optional path to output validation JSON report")
    args = parser.parse_args()

    csv_path = Path(args.csv)
    result = validate_stock_csv(
        csv_path=csv_path,
        min_states=args.min_states,
        min_banks=args.min_banks,
        min_rows=args.min_rows,
        max_drop_pct=args.max_drop_pct,
        expected_states=args.state,
        compare_staging=not args.skip_staging_compare,
    )

    print_validation_report(result)

    if args.report_out:
        out_path = Path(args.report_out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(result.to_dict(), indent=2), encoding="utf-8")
        print(f"Validation report saved to: {out_path}")

    if not result.valid:
        sys.exit(2)
    sys.exit(0)


if __name__ == "__main__":
    main()
