"""
Blood Stock Connector -- Orchestrator
======================================
Runs the full pipeline:
  1. Scrape e-RaktKosh -> blood_stock_scraped.csv
  2. Import CSV -> blood_stock_import_staging (delete + reinsert per bank)

Usage (full run):
  python scripts/run_connector.py

Usage (single state only):
  python scripts/run_connector.py --state "Delhi" --state "Maharashtra"

Usage (import-only from existing CSV):
  python scripts/run_connector.py --import-only --csv blood_stock_import_filtered.csv

Usage (dry-run to verify without touching DB):
  python scripts/run_connector.py --import-only --csv blood_stock_import_filtered.csv --dry-run

Usage (scrape only, skip import):
  python scripts/run_connector.py --scrape-only --out blood_stock_scraped.csv

Notes:
  - The scraper requires network access to https://eraktkosh.in
  - The importer requires VITE_SUPABASE_URL + VITE_SUPABASE_ANON_KEY in .env
  - Blood bank IDs (bank_<hex>) are deterministic SHA-256 hashes -- same bank
    always gets same ID across runs
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from pathlib import Path

SCRIPTS_DIR = Path(__file__).parent
PROJECT_ROOT = SCRIPTS_DIR.parent

DEFAULT_OUT = PROJECT_ROOT / "blood_stock_scraped.csv"


def run_step(cmd: list[str], label: str) -> int:
    print(f"\n{'='*60}")
    print(f"STEP: {label}")
    print(f"CMD:  {' '.join(cmd)}")
    print("=" * 60, flush=True)
    result = subprocess.run(cmd, cwd=str(PROJECT_ROOT))
    if result.returncode != 0:
        print(f"\nERROR: {label} failed with exit code {result.returncode}", file=sys.stderr)
    return result.returncode


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Blood Stock Connector: scrape e-RaktKosh -> import to Supabase staging"
    )
    parser.add_argument(
        "--state", action="append", default=None,
        help="Scrape only this state (repeatable). Default: all states.",
    )
    parser.add_argument(
        "--out", default=str(DEFAULT_OUT),
        help=f"Scraped CSV output path (default: {DEFAULT_OUT})",
    )
    parser.add_argument(
        "--csv", default=None,
        help="Import from this existing CSV instead of scraping (use with --import-only)",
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
        help="Pass --dry-run to importer: show what would happen without DB writes",
    )
    parser.add_argument(
        "--no-headless", action="store_true", default=False,
        help="Run browser with visible UI (useful for debugging CAPTCHA/login)",
    )
    args = parser.parse_args()

    if args.import_only and args.scrape_only:
        print("ERROR: --import-only and --scrape-only are mutually exclusive", file=sys.stderr)
        sys.exit(1)

    # -- Step 1: Scrape ----------------------------------------------------------
    scraped_csv = Path(args.csv) if args.csv else Path(args.out)

    if not args.import_only:
        scrape_cmd = [sys.executable, str(SCRIPTS_DIR / "scrape_eraktkosh.py"), "--out", str(scraped_csv)]
        if args.state:
            for s in args.state:
                scrape_cmd += ["--state", s]
        if args.no_headless:
            scrape_cmd.append("--no-headless")

        rc = run_step(scrape_cmd, "e-RaktKosh Scraper")
        if rc != 0:
            print("Aborting due to scrape failure.", file=sys.stderr)
            sys.exit(rc)

        if not scraped_csv.exists():
            print(f"ERROR: Scraper did not produce {scraped_csv}", file=sys.stderr)
            sys.exit(1)

    # -- Step 2: Import ----------------------------------------------------------
    if not args.scrape_only:
        csv_path = Path(args.csv) if args.csv else scraped_csv
        if not csv_path.exists():
            print(f"ERROR: CSV not found: {csv_path}", file=sys.stderr)
            print("       Use --import-only --csv <path> or run without --import-only to scrape first.", file=sys.stderr)
            sys.exit(1)

        import_cmd = [sys.executable, str(SCRIPTS_DIR / "import_staging.py"), "--csv", str(csv_path)]
        if args.dry_run:
            import_cmd.append("--dry-run")

        rc = run_step(import_cmd, "Staging Importer")
        if rc != 0:
            print("Import step failed.", file=sys.stderr)
            sys.exit(rc)

    print("\n\nConnector finished successfully.")


if __name__ == "__main__":
    main()
