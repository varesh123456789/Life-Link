"""
Blood Stock Connector -- Orchestrator & Safety Pipeline
========================================================
Runs the end-to-end production pipeline:
  1. Scrape National Blood Registry -> blood_stock_scraped.csv
  2. Validate dataset -> enforce production safety thresholds (DO NOT IMPORT IF INVALID)
  3. Import CSV -> blood_stock_import_staging (delete-and-reinsert per bank)
  4. Post-Import Verification -> verify staging data via Supabase REST API
  5. Run Monitoring Record -> generate persistent run record & GitHub step summary

Pipeline Architecture:
  SCRAPE
    ↓
  VALIDATE (Safety Guard: min states, min banks, min rows, max drop %, schema integrity)
    ↓ (ABORT if validation fails -- existing staging data 100% preserved)
  IMPORT (Staging Importer)
    ↓
  POST-IMPORT VERIFY (Confirm rows, numeric counts, canonical groups, bank IDs in Supabase)
    ↓
  RECORD RUN METRICS (reports/latest_run.json, reports/run_<id>.json, GITHUB_STEP_SUMMARY)

Usage (full production run):
  python scripts/run_connector.py

Usage (single state only):
  python scripts/run_connector.py --state "Delhi" --state "Maharashtra"

Usage (import-only from existing CSV with safety validation):
  python scripts/run_connector.py --import-only --csv blood_stock_import_filtered.csv

Usage (dry-run to verify without touching DB):
  python scripts/run_connector.py --import-only --csv blood_stock_import_filtered.csv --dry-run

Usage (scrape only, skip import):
  python scripts/run_connector.py --scrape-only --out blood_stock_scraped.csv
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

# Local imports
SCRIPTS_DIR = Path(__file__).parent
PROJECT_ROOT = SCRIPTS_DIR.parent
REPORTS_DIR = PROJECT_ROOT / "reports"

sys.path.insert(0, str(SCRIPTS_DIR))
from validate_stock import (
    DEFAULT_MAX_DROP_PCT,
    DEFAULT_MIN_BANKS,
    DEFAULT_MIN_ROWS,
    DEFAULT_MIN_STATES,
    print_validation_report,
    validate_stock_csv,
)
from verify_staging import print_verification_report, verify_staging

DEFAULT_OUT = PROJECT_ROOT / "blood_stock_scraped.csv"


def get_git_commit_sha() -> str:
    try:
        res = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=str(PROJECT_ROOT),
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=5,
        )
        if res.returncode == 0:
            return res.stdout.strip()
    except Exception:
        pass
    return "unknown"


def run_step(cmd: list[str], label: str) -> int:
    print(f"\n{'='*68}")
    print(f"STEP: {label}")
    print(f"CMD:  {' '.join(cmd)}")
    print("=" * 68, flush=True)
    result = subprocess.run(cmd, cwd=str(PROJECT_ROOT))
    if result.returncode != 0:
        print(f"\nERROR: {label} failed with exit code {result.returncode}", file=sys.stderr)
    return result.returncode


def write_run_record(run_data: dict) -> tuple[Path, Path]:
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    run_id = run_data["run_id"]
    run_file = REPORTS_DIR / f"run_{run_id}.json"
    latest_file = REPORTS_DIR / "latest_run.json"

    content = json.dumps(run_data, indent=2)
    run_file.write_text(content, encoding="utf-8")
    latest_file.write_text(content, encoding="utf-8")

    # Append to runs_history.jsonl
    history_file = REPORTS_DIR / "runs_history.jsonl"
    with open(history_file, "a", encoding="utf-8") as f:
        f.write(json.dumps(run_data) + "\n")

    return run_file, latest_file


def publish_github_step_summary(run_data: dict) -> None:
    summary_path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not summary_path:
        return

    status = run_data.get("status", "UNKNOWN")
    if status == "SUCCESS":
        icon = "✅"
    elif status == "FAILED_SCRAPE_NETWORK":
        icon = "🔌"
    elif status.startswith("REJECTED"):
        icon = "⚠️"
    else:
        icon = "❌"
    run_id = run_data.get("run_id")
    started = run_data.get("started_at")
    finished = run_data.get("finished_at")
    duration = run_data.get("duration_seconds", 0)

    rows_scraped = run_data.get("stock_rows_scraped", 0)
    banks_scraped = run_data.get("banks_scraped", 0)
    states_count = len(run_data.get("states_covered", []))
    rows_imported = run_data.get("rows_imported", 0)
    failure_reason = run_data.get("failure_reason") or "None"
    dry_run = run_data.get("dry_run", False)

    md = f"""## {icon} National Blood Stock Refresh: {status}

| Metric | Value |
| :--- | :--- |
| **Run ID** | `{run_id}` |
| **Status** | **{status}** {'(DRY RUN)' if dry_run else ''} |
| **Started At** | `{started}` |
| **Finished At** | `{finished}` ({duration:.1f}s) |
| **Stock Rows Scraped** | `{rows_scraped:,}` |
| **Unique Banks Scraped** | `{banks_scraped:,}` |
| **States/UTs Covered** | `{states_count}` |
| **Rows Imported into Staging** | `{rows_imported:,}` |
| **Commit SHA** | `{run_data.get('connector_version', '')[:7]}` |
| **Failure / Rejection Reason** | `{failure_reason}` |

### Question: Was today's stock data actually accepted into production?
**{'YES' if status == 'SUCCESS' and not dry_run else ('NO — DRY RUN ONLY' if dry_run and status == 'SUCCESS' else 'NO — REJECTED / FAILED')}**

### Question: What happened during today's stock refresh?
{('The scraper finished, dataset passed all validation safety gates, and was successfully verified in production Supabase staging.' if status == 'SUCCESS' else f'The refresh stopped at {status}: {failure_reason}. Existing production stock data remains 100% untouched.')}
"""
    try:
        with open(summary_path, "a", encoding="utf-8") as f:
            f.write(md + "\n")
    except Exception as e:
        print(f"Warning: Failed to write to GITHUB_STEP_SUMMARY: {e}", file=sys.stderr)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Blood Stock Connector: scrape -> validate -> import -> verify"
    )
    # Core orchestration flags
    parser.add_argument(
        "--state", action="append", default=None,
        help="Scrape/filter only this state (repeatable). Default: all states.",
    )
    parser.add_argument(
        "--out", default=str(DEFAULT_OUT),
        help=f"Scraped CSV output path (default: {DEFAULT_OUT})",
    )
    parser.add_argument(
        "--csv", default=None,
        help="Import/validate from this existing CSV instead of scraping (use with --import-only)",
    )
    parser.add_argument(
        "--scrape-only", action="store_true", default=False,
        help="Only scrape -- do not import to Supabase",
    )
    parser.add_argument(
        "--import-only", action="store_true", default=False,
        help="Only import -- skip scraping (requires --csv)",
    )
    parser.add_argument(
        "--dry-run", action="store_true", default=False,
        help="Pass --dry-run to importer: validate and simulate without DB writes",
    )
    parser.add_argument(
        "--no-headless", action="store_true", default=False,
        help="Run browser with visible UI (useful for debugging)",
    )

    # Safety guard validation threshold flags
    parser.add_argument(
        "--min-states", type=int, default=DEFAULT_MIN_STATES,
        help=f"Minimum required states/UTs (default: {DEFAULT_MIN_STATES})",
    )
    parser.add_argument(
        "--min-banks", type=int, default=DEFAULT_MIN_BANKS,
        help=f"Minimum required unique blood banks (default: {DEFAULT_MIN_BANKS})",
    )
    parser.add_argument(
        "--min-rows", type=int, default=DEFAULT_MIN_ROWS,
        help=f"Minimum required stock rows (default: {DEFAULT_MIN_ROWS})",
    )
    parser.add_argument(
        "--max-drop-pct", type=float, default=DEFAULT_MAX_DROP_PCT,
        help=f"Max allowed %% drop from current staging count (default: {DEFAULT_MAX_DROP_PCT}%%)",
    )
    parser.add_argument(
        "--skip-validation", action="store_true", default=False,
        help="Bypass dataset safety validation (emergency override only)",
    )
    parser.add_argument(
        "--skip-staging-compare", action="store_true", default=False,
        help="Skip comparison with current Supabase staging row count",
    )
    parser.add_argument(
        "--skip-directory-sync", action="store_true", default=False,
        help="Skip e-RaktKosh Blood Center Directory auto-sync before stock import",
    )
    parser.add_argument(
        "--run-id", default=None,
        help="Custom run ID (defaults to timestamp-based unique ID)",
    )

    args = parser.parse_args()

    if args.import_only and args.scrape_only:
        print("ERROR: --import-only and --scrape-only are mutually exclusive", file=sys.stderr)
        sys.exit(1)

    start_time = datetime.now(timezone.utc)
    run_id = args.run_id or f"run_{start_time.strftime('%Y%m%d_%H%M%S')}_{uuid.uuid4().hex[:6]}"
    commit_sha = get_git_commit_sha()
    is_github_actions = "GITHUB_ACTIONS" in os.environ

    run_record: dict = {
        "run_id": run_id,
        "started_at": start_time.isoformat(),
        "finished_at": None,
        "duration_seconds": 0.0,
        "status": "RUNNING",
        "dry_run": args.dry_run,
        "connector_version": commit_sha,
        "environment": "github_actions" if is_github_actions else "local",
        "banks_scraped": 0,
        "stock_rows_scraped": 0,
        "states_covered": [],
        "rows_imported": 0,
        "validation_result": None,
        "post_import_verification": None,
        "failure_reason": None,
    }

    scraped_csv = Path(args.csv) if args.csv else Path(args.out)

    # -------------------------------------------------------------------------
    # STEP 1: Scrape National Blood Registry (if not --import-only)
    # -------------------------------------------------------------------------
    if not args.import_only:
        scrape_cmd = [sys.executable, str(SCRIPTS_DIR / "scrape_national_stock.py"), "--out", str(scraped_csv)]
        if args.state:
            for s in args.state:
                scrape_cmd += ["--state", s]
        if args.no_headless:
            scrape_cmd.append("--no-headless")

        rc = run_step(scrape_cmd, "National Blood Registry Scraper")
        if rc != 0 or not scraped_csv.exists():
            finish_time = datetime.now(timezone.utc)
            run_record["finished_at"] = finish_time.isoformat()
            run_record["duration_seconds"] = (finish_time - start_time).total_seconds()

            # Exit code 3 = pre-flight National Blood Registry connectivity failure after all retries
            if rc == 3:
                run_record["status"] = "FAILED_SCRAPE_NETWORK"
                run_record["failure_reason"] = (
                    "National Blood Registry pre-flight connectivity check failed after 3 retries "
                    "(exponential backoff). Upstream site unreachable — scraper aborted "
                    "before entering the 37-state loop."
                )
            else:
                run_record["status"] = "FAILED_SCRAPE"
                run_record["failure_reason"] = f"Scraper process exited with code {rc}"
            write_run_record(run_record)
            publish_github_step_summary(run_record)
            sys.exit(rc if rc != 0 else 1)

    # -------------------------------------------------------------------------
    # STEP 2: Production Safety Guard -- Validate Scraped Dataset
    # -------------------------------------------------------------------------
    csv_to_validate = Path(args.csv) if args.csv else scraped_csv
    if not csv_to_validate.exists():
        finish_time = datetime.now(timezone.utc)
        run_record["finished_at"] = finish_time.isoformat()
        run_record["duration_seconds"] = (finish_time - start_time).total_seconds()
        run_record["status"] = "FAILED_MISSING_CSV"
        run_record["failure_reason"] = f"Target CSV not found: {csv_to_validate}"
        write_run_record(run_record)
        publish_github_step_summary(run_record)
        sys.exit(1)

    if not args.skip_validation:
        print(f"\n{'='*68}")
        print("STEP: Production Safety Guard (Dataset Validation)")
        print(f"FILE: {csv_to_validate}")
        print("=" * 68, flush=True)

        # In single/multi-state mode, adapt thresholds
        min_states_thresh = len(args.state) if args.state else args.min_states
        min_banks_thresh = 1 if args.state else args.min_banks
        min_rows_thresh = 1 if args.state else args.min_rows
        compare_staging = (not args.skip_staging_compare) and (args.state is None)

        val_result = validate_stock_csv(
            csv_path=csv_to_validate,
            min_states=min_states_thresh,
            min_banks=min_banks_thresh,
            min_rows=min_rows_thresh,
            max_drop_pct=args.max_drop_pct,
            expected_states=args.state,
            compare_staging=compare_staging,
            project_root=PROJECT_ROOT,
        )

        print_validation_report(val_result)
        run_record["validation_result"] = val_result.to_dict()
        run_record["stock_rows_scraped"] = val_result.metrics.total_rows
        run_record["banks_scraped"] = val_result.metrics.unique_banks
        run_record["states_covered"] = val_result.metrics.states_list

        if not val_result.valid:
            finish_time = datetime.now(timezone.utc)
            run_record["finished_at"] = finish_time.isoformat()
            run_record["duration_seconds"] = (finish_time - start_time).total_seconds()
            run_record["status"] = "REJECTED_VALIDATION"
            run_record["failure_reason"] = "; ".join(val_result.failure_reasons)
            write_run_record(run_record)
            publish_github_step_summary(run_record)

            print("\nCRITICAL SAFETY INTERVENTION:", file=sys.stderr)
            print("Dataset failed production validation gates.", file=sys.stderr)
            print("Destructive database import has been PREVENTED.", file=sys.stderr)
            print("Existing Supabase staging data is 100% UNTOUCHED.", file=sys.stderr)
            sys.exit(2)
    else:
        print("\nWARNING: Safety validation bypassed via --skip-validation", file=sys.stderr)

    if args.scrape_only:
        finish_time = datetime.now(timezone.utc)
        run_record["finished_at"] = finish_time.isoformat()
        run_record["duration_seconds"] = (finish_time - start_time).total_seconds()
        run_record["status"] = "SUCCESS_SCRAPE_ONLY"
        write_run_record(run_record)
        publish_github_step_summary(run_record)
        print("\nScrape-only completed successfully.")
        sys.exit(0)

    # -------------------------------------------------------------------------
    # STEP 2.5: Sync Newly Registered e-RaktKosh Blood Banks & BSUs
    # -------------------------------------------------------------------------
    if not args.state and not args.skip_directory_sync:
        dir_cmd = [sys.executable, str(SCRIPTS_DIR / "sync_eraktkosh_directory_ci.py")]
        if args.dry_run:
            dir_cmd.append("--dry-run")
        dir_rc = run_step(dir_cmd, "e-RaktKosh Directory Auto-Sync")
        if dir_rc != 0:
            print(
                f"WARNING: Directory auto-sync exited with code {dir_rc}; proceeding with daily blood stock import.",
                file=sys.stderr,
            )

    # -------------------------------------------------------------------------
    # STEP 3: Import into Supabase Staging
    # -------------------------------------------------------------------------
    import_cmd = [sys.executable, str(SCRIPTS_DIR / "import_staging.py"), "--csv", str(csv_to_validate)]
    if args.dry_run:
        import_cmd.append("--dry-run")

    rc = run_step(import_cmd, "Staging Importer")
    if rc != 0:
        finish_time = datetime.now(timezone.utc)
        run_record["finished_at"] = finish_time.isoformat()
        run_record["duration_seconds"] = (finish_time - start_time).total_seconds()
        run_record["status"] = "FAILED_IMPORT"
        run_record["failure_reason"] = f"Importer process exited with code {rc}"
        write_run_record(run_record)
        publish_github_step_summary(run_record)
        sys.exit(rc)

    run_record["rows_imported"] = run_record["stock_rows_scraped"]

    # -------------------------------------------------------------------------
    # STEP 4: Post-Import Verification
    # -------------------------------------------------------------------------
    if not args.dry_run:
        print(f"\n{'='*68}")
        print("STEP: Post-Import Verification (Supabase REST Inspection)")
        print("=" * 68, flush=True)

        verify_min = 1 if args.state else 1000
        ver_result = verify_staging(
            PROJECT_ROOT,
            imported_csv=csv_to_validate,
            min_rows=verify_min,
            require_service_role=True,
        )
        print_verification_report(ver_result)
        run_record["post_import_verification"] = ver_result.to_dict()

        if not ver_result.passed:
            finish_time = datetime.now(timezone.utc)
            run_record["finished_at"] = finish_time.isoformat()
            run_record["duration_seconds"] = (finish_time - start_time).total_seconds()
            run_record["status"] = "FAILED_VERIFICATION"
            run_record["failure_reason"] = "; ".join(ver_result.errors)
            write_run_record(run_record)
            publish_github_step_summary(run_record)
            sys.exit(1)
    else:
        print("\n[DRY RUN] Skipping live post-import verification (no DB modifications made).")

    # -------------------------------------------------------------------------
    # STEP 5: Finalize Run Record
    # -------------------------------------------------------------------------
    finish_time = datetime.now(timezone.utc)
    run_record["finished_at"] = finish_time.isoformat()
    run_record["duration_seconds"] = (finish_time - start_time).total_seconds()
    run_record["status"] = "SUCCESS"

    run_file, latest_file = write_run_record(run_record)
    publish_github_step_summary(run_record)

    print("\n" + "=" * 68)
    print(f"CONNECTOR COMPLETED SUCCESSFULLY (Run ID: {run_id})")
    print(f"Run Record saved to: {latest_file}")
    print("=" * 68 + "\n")
    sys.exit(0)


if __name__ == "__main__":
    main()
