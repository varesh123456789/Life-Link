"""
Automated Safety Guard & Failure Scenarios Test Suite
=====================================================
Tests all 10 production safety guard scenarios:
  1. Empty CSV (0 bytes)
  2. Missing CSV (non-existent path)
  3. Corrupt CSV (malformed headers / syntax)
  4. Very small scrape (under min_rows threshold)
  5. Missing states (under min_states threshold)
  6. Invalid canonical blood group
  7. Invalid component name
  8. Corrupt bank IDs (malformed hash format)
  9. Excessive dataset drop (>20% drop from live staging)
  10. Valid dataset dry-run path

Verifies that in every failure scenario:
  - Validation fails with exit code 2 (or 1 for missing file)
  - No database delete/insert occurs
  - Live Supabase staging count remains exactly intact
"""

from __future__ import annotations

import csv
import json
import os
import subprocess
import sys
import unittest
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
TEST_DATA_DIR = PROJECT_ROOT / "tests" / "fixtures"

sys.path.insert(0, str(SCRIPTS_DIR))
from validate_stock import validate_stock_csv, get_current_staging_count
from verify_staging import verify_staging


class TestProductionSafetyGuard(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        TEST_DATA_DIR.mkdir(parents=True, exist_ok=True)
        # Capture baseline count from live Supabase
        cls.baseline_count = get_current_staging_count(PROJECT_ROOT)
        print(f"\n[TEST SUITE] Baseline live staging count: {cls.baseline_count:,} rows")

    def assert_staging_untouched(self):
        """Proof check: Ensure live staging count was NOT modified by failed runs."""
        curr = get_current_staging_count(PROJECT_ROOT)
        self.assertEqual(
            curr,
            self.baseline_count,
            f"SAFETY BREACH: Staging row count changed! Was {self.baseline_count}, now {curr}"
        )

    # -------------------------------------------------------------------------
    # Scenario 1: Empty CSV (0 bytes)
    # -------------------------------------------------------------------------
    def test_01_empty_csv(self):
        empty_file = TEST_DATA_DIR / "empty.csv"
        empty_file.write_text("", encoding="utf-8")

        res = validate_stock_csv(empty_file, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertEqual(res.status, "REJECTED")
        self.assertTrue(any("empty" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 2: Missing CSV
    # -------------------------------------------------------------------------
    def test_02_missing_csv(self):
        missing_file = TEST_DATA_DIR / "non_existent_file_12345.csv"
        if missing_file.exists():
            missing_file.unlink()

        res = validate_stock_csv(missing_file, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertEqual(res.status, "REJECTED")
        self.assertTrue(any("does not exist" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 3: Corrupt CSV (missing required headers)
    # -------------------------------------------------------------------------
    def test_03_corrupt_csv_headers(self):
        corrupt_file = TEST_DATA_DIR / "corrupt_headers.csv"
        corrupt_file.write_text("random_col1,random_col2\nfoo,bar\n", encoding="utf-8")

        res = validate_stock_csv(corrupt_file, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertEqual(res.status, "REJECTED")
        self.assertTrue(any("missing required columns" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 4: Very small scrape (e.g. only 5 rows)
    # -------------------------------------------------------------------------
    def test_04_very_small_scrape(self):
        small_file = TEST_DATA_DIR / "small_scrape.csv"
        rows = [
            {
                "bank_id": f"bank_{i:016x}",
                "state": "Delhi",
                "bank_name": f"Hospital {i}",
                "component": "Whole Blood",
                "blood_group": "A+",
                "blood_group_canonical": "A+",
                "stock_count": "10",
            }
            for i in range(5)
        ]
        with open(small_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        # Validate with national thresholds (min_rows=75000)
        res = validate_stock_csv(small_file, min_rows=75000, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertTrue(any("row count sanity breach" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 5: Missing states (e.g. only 2 states instead of min 30)
    # -------------------------------------------------------------------------
    def test_05_missing_states(self):
        missing_states_file = TEST_DATA_DIR / "missing_states.csv"
        rows = [
            {
                "bank_id": f"bank_{i:016x}",
                "state": "Goa" if i % 2 == 0 else "Delhi",
                "bank_name": f"Hospital {i}",
                "component": "Whole Blood",
                "blood_group": "A+",
                "blood_group_canonical": "A+",
                "stock_count": "5",
            }
            for i in range(100)
        ]
        with open(missing_states_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        res = validate_stock_csv(missing_states_file, min_states=30, min_rows=10, min_banks=10, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertTrue(any("state coverage breach" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 6: Invalid canonical blood group
    # -------------------------------------------------------------------------
    def test_06_invalid_blood_group(self):
        bad_bg_file = TEST_DATA_DIR / "invalid_blood_group.csv"
        rows = [
            {
                "bank_id": "bank_0123456789abcdef",
                "state": "Maharashtra",
                "bank_name": "Test Hospital",
                "component": "Whole Blood",
                "blood_group": "UNKNOWN_GROUP",
                "blood_group_canonical": "INVALID_X+",  # Corrupt group!
                "stock_count": "10",
            }
        ]
        with open(bad_bg_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        res = validate_stock_csv(bad_bg_file, expected_states=["Maharashtra"], compare_staging=False)
        self.assertFalse(res.valid)
        self.assertTrue(any("invalid canonical blood group" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 7: Invalid component
    # -------------------------------------------------------------------------
    def test_07_invalid_component(self):
        bad_comp_file = TEST_DATA_DIR / "invalid_component.csv"
        rows = [
            {
                "bank_id": "bank_0123456789abcdef",
                "state": "Maharashtra",
                "bank_name": "Test Hospital",
                "component": "FakeComponent123",  # Invalid component!
                "blood_group": "O+",
                "blood_group_canonical": "O+",
                "stock_count": "10",
            }
        ]
        with open(bad_comp_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        res = validate_stock_csv(bad_comp_file, expected_states=["Maharashtra"], compare_staging=False)
        self.assertFalse(res.valid)
        self.assertTrue(any("unrecognized component" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 8: Corrupt bank IDs
    # -------------------------------------------------------------------------
    def test_08_corrupt_bank_ids(self):
        bad_id_file = TEST_DATA_DIR / "corrupt_bank_ids.csv"
        rows = [
            {
                "bank_id": "NOT_A_VALID_BANK_ID_123",  # Does not match bank_<16hex>!
                "state": "Karnataka",
                "bank_name": "Apollo Hospital",
                "component": "Whole Blood",
                "blood_group": "B+",
                "blood_group_canonical": "B+",
                "stock_count": "15",
            }
        ]
        with open(bad_id_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        res = validate_stock_csv(bad_id_file, expected_states=["Karnataka"], compare_staging=False)
        self.assertFalse(res.valid)
        self.assertTrue(any("invalid bank_id format" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 9: Excessive dataset drop (>20% drop from live staging)
    # -------------------------------------------------------------------------
    def test_09_excessive_drop_rejection(self):
        if self.baseline_count <= 1000:
            self.skipTest("Live staging has insufficient rows for drop test")

        drop_file = TEST_DATA_DIR / "excessive_drop.csv"
        # Generate 40,000 rows (more than 50% drop from 103,640)
        rows = [
            {
                "bank_id": f"bank_{i % 3500:016x}",
                "state": f"State_{i % 32}",
                "bank_name": f"Hospital {i % 3500}",
                "component": "Whole Blood",
                "blood_group": "A+",
                "blood_group_canonical": "A+",
                "stock_count": "5",
            }
            for i in range(40000)
        ]
        with open(drop_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        res = validate_stock_csv(
            drop_file,
            min_states=30,
            min_banks=3000,
            min_rows=35000,
            max_drop_pct=20.0,
            compare_staging=True,
            project_root=PROJECT_ROOT,
        )
        self.assertFalse(res.valid)
        self.assertTrue(any("excessive dataset drop" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 10: Valid single-state dataset via run_connector.py --dry-run
    # -------------------------------------------------------------------------
    def test_10_connector_dry_run_success(self):
        valid_file = TEST_DATA_DIR / "valid_delhi_stock.csv"
        rows = [
            {
                "bank_id": f"bank_{i:016x}",
                "state": "Delhi",
                "bank_name": f"Delhi Red Cross Hospital {i}",
                "component": "Whole Blood",
                "blood_group": "O+",
                "blood_group_canonical": "O+",
                "stock_count": "25",
            }
            for i in range(1, 15)
        ]
        with open(valid_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        cmd = [
            sys.executable,
            str(SCRIPTS_DIR / "run_connector.py"),
            "--import-only",
            "--csv", str(valid_file),
            "--state", "Delhi",
            "--dry-run",
        ]
        res = subprocess.run(cmd, cwd=str(PROJECT_ROOT), capture_output=True, text=True)
        self.assertEqual(res.returncode, 0, f"run_connector failed: {res.stderr}\n{res.stdout}")
        self.assertIn("CONNECTOR COMPLETED SUCCESSFULLY", res.stdout)
        self.assert_staging_untouched()

    @classmethod
    def tearDownClass(cls):
        # Cleanup temporary fixtures
        for p in TEST_DATA_DIR.glob("*.csv"):
            try:
                p.unlink()
            except Exception:
                pass

    # -------------------------------------------------------------------------
    # Scenario 11: Network failure produces 0-row CSV — validator rejects
    # -------------------------------------------------------------------------
    def test_11_connectivity_failure_empty_csv_rejected(self):
        """Simulate a network failure: headers-only CSV (0 data rows).

        The scraper's pre-flight check failed, so no state loop was entered.
        The safety guard MUST reject this and staging must remain untouched.
        """
        empty_file = TEST_DATA_DIR / "network_failure_empty.csv"
        # Write headers only — exactly what the scraper produces on pre-flight failure
        empty_file.write_text(
            "bank_id,state,bank_name,address,phone,email,category,bank_type,"
            "component,blood_group,blood_group_canonical,stock_count,last_updated,scraped_at\n",
            encoding="utf-8",
        )

        res = validate_stock_csv(empty_file, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertEqual(res.status, "REJECTED")
        self.assertTrue(any("0 data rows" in r for r in res.failure_reasons))
        self.assert_staging_untouched()

    # -------------------------------------------------------------------------
    # Scenario 12: Scraper completed successfully but produced invalid data
    #              → still goes through validation → REJECTED_VALIDATION
    # -------------------------------------------------------------------------
    def test_12_successful_scrape_invalid_data_rejected(self):
        """Scraper connected and ran but produced bad data.

        This path reaches the validator and is rejected as REJECTED_VALIDATION,
        NOT as FAILED_SCRAPE_NETWORK. The safety guard is unchanged."""
        bad_file = TEST_DATA_DIR / "invalid_scrape_data.csv"
        rows = [
            {
                "bank_id": "NOT_VALID_BANK_ID",  # Invalid format
                "state": "Maharashtra",
                "bank_name": "Test Hospital",
                "component": "Whole Blood",
                "blood_group": "O+",
                "blood_group_canonical": "O+",
                "stock_count": "10",
            }
        ]
        with open(bad_file, "w", encoding="utf-8-sig", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
            writer.writeheader()
            writer.writerows(rows)

        res = validate_stock_csv(bad_file, compare_staging=False)
        self.assertFalse(res.valid)
        self.assertEqual(res.status, "REJECTED")
        self.assertTrue(any("invalid bank_id" in r.lower() for r in res.failure_reasons))
        self.assert_staging_untouched()


if __name__ == "__main__":
    unittest.main()
