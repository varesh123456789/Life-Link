"""
Unit Tests: Post-Import Verifier Bug Reproduction & Verified Fix
================================================================
Tests the exact post-import verification behavior under National Blood Registry data profiles:
  1. Reproduces the production bug: 10 sampled banks with 80 rows each causes
     the legacy verifier (with limit=100) to only see rows for the first 2 banks
     and report the other 8 as missing.
  2. Proves requirement 1: Verified individual-bank query in verify_staging.py detects
     all 10 sampled banks regardless of row-count explosion per bank.
  3. Proves requirement 2: Genuinely missing bank is still detected and fails verification.
  4. Proves requirement 3: Existing service-role requirement remains strictly enforced.
  5. Proves requirement 4: Existing post-import sanity checks remain intact.
  6. Proves requirement 5: Verification is strictly read-only; no database mutations occur.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import os
import random
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).parent.parent
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
FIXTURES_DIR = PROJECT_ROOT / "tests" / "fixtures"

sys.path.insert(0, str(SCRIPTS_DIR))
import verify_staging
from verify_staging import (
    STAGING_TABLE,
    VerificationDetails,
    VerificationResult,
    get_client,
    parse_jwt_claims,
    verify_staging as actual_verify_staging,
)
from validate_stock import get_current_staging_count


def make_jwt(role: str) -> str:
    header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).decode().rstrip("=")
    payload = base64.urlsafe_b64encode(json.dumps({"role": role, "iss": "supabase"}).encode()).decode().rstrip("=")
    signature = "test_signature_xyz"
    return f"{header}.{payload}.{signature}"


def legacy_verify_staging(
    project_root: Path,
    imported_csv: Path | None = None,
    min_rows: int = 1000,
    require_service_role: bool = False,
) -> VerificationResult:
    """Old implementation with `bank_id=in.(...)&limit=100` demonstrating the bug."""
    import requests

    url, key = get_client(project_root, require_service_role=require_service_role)
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
    }

    errors: list[str] = []
    warnings: list[str] = []
    details = VerificationDetails()

    # Total count
    count_headers = dict(headers)
    count_headers["Prefer"] = "count=exact"
    r = requests.get(f"{url}/rest/v1/{STAGING_TABLE}?select=*&limit=1", headers=count_headers, timeout=20)
    cr = r.headers.get("content-range", "")
    if "/" in cr:
        total_str = cr.split("/")[1].strip()
        if total_str.isdigit():
            details.staging_row_count = int(total_str)

    # Sample rows
    r_sample = requests.get(
        f"{url}/rest/v1/{STAGING_TABLE}?select=bank_id,state,bank_name,component,blood_group_canonical,stock_count&limit=100",
        headers=headers,
        timeout=20,
    )
    if r_sample.status_code == 200:
        details.sample_rows_inspected = len(r_sample.json())
        details.numeric_counts_valid = True
        details.blood_groups_valid = True
        details.components_valid = True

    # Legacy Sampled Banks Check: single query with limit=100
    if imported_csv and imported_csv.exists():
        csv_bank_ids = set()
        with open(imported_csv, "r", encoding="utf-8-sig") as f:
            for row in csv.DictReader(f):
                if row.get("bank_id"):
                    csv_bank_ids.add(row["bank_id"])

        if csv_bank_ids:
            sampled_ids = sorted(list(csv_bank_ids))[:10]
            details.sample_banks_checked = len(sampled_ids)
            ids_filter = ",".join(sampled_ids)
            r_verify = requests.get(
                f"{url}/rest/v1/{STAGING_TABLE}?select=bank_id&bank_id=in.({ids_filter})&limit=100",
                headers=headers,
                timeout=20,
            )
            if r_verify.status_code == 200:
                found_ids = {row["bank_id"] for row in r_verify.json()}
                details.sample_banks_found = len(found_ids)
                missing_sampled = set(sampled_ids) - found_ids
                if missing_sampled:
                    errors.append(f"Sampled banks from CSV not found in staging table: {sorted(list(missing_sampled))}")

    is_passed = len(errors) == 0
    return VerificationResult(
        passed=is_passed,
        status="PASS" if is_passed else "FAIL",
        errors=errors,
        warnings=warnings,
        details=details,
    )


class TestVerifyStagingFix(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        FIXTURES_DIR.mkdir(parents=True, exist_ok=True)
        cls.baseline_count = get_current_staging_count(PROJECT_ROOT)
        cls.service_key = make_jwt("service_role")

        # Create a test CSV with 10 bank IDs
        cls.test_csv = FIXTURES_DIR / "test_sampled_banks_fix.csv"
        cls.bank_ids = [f"bank_{i:016x}" for i in range(1, 11)]
        with open(cls.test_csv, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["bank_id", "state", "bank_name", "component", "blood_group_canonical", "stock_count"])
            for bid in cls.bank_ids:
                writer.writerow([bid, "Delhi", f"Bank {bid}", "Whole Blood", "O+", "25"])

    def assert_live_staging_untouched(self):
        curr = get_current_staging_count(PROJECT_ROOT)
        self.assertEqual(
            curr,
            self.baseline_count,
            f"SAFETY BREACH: Live staging count modified! Was {self.baseline_count}, now {curr}"
        )

    # -------------------------------------------------------------------------
    # Test 1: Reproduce Production Bug with Legacy Verifier Logic
    # -------------------------------------------------------------------------
    def test_01_reproduce_production_bug_with_legacy_verifier(self):
        """
        Demonstrates the exact production bug:
        When 10 banks are in staging with 80 rows each, the legacy logic queries
        `bank_id=in.(10 IDs)&limit=100`. PostgREST returns at most 100 rows,
        which are filled by the first 2 banks (80 + 20 rows).
        The legacy verifier incorrectly reports the other 8 banks as missing.
        """
        def mock_get(url_arg, headers=None, timeout=None):
            resp = MagicMock()
            if "select=*&limit=1" in url_arg:
                resp.status_code = 200
                resp.headers = {"content-range": "0-0/356231"}
                return resp
            if "component,blood_group_canonical" in url_arg:
                resp.status_code = 200
                resp.json.return_value = [
                    {
                        "bank_id": self.bank_ids[0],
                        "state": "Delhi",
                        "bank_name": "Bank 1",
                        "component": "Whole Blood",
                        "blood_group_canonical": "O+",
                        "stock_count": "10",
                    }
                ]
                return resp
            if "bank_id=in." in url_arg:
                resp.status_code = 200
                # PostgREST limit=100 returned 100 rows: 80 for bank 1, 20 for bank 2
                returned_rows = [{"bank_id": self.bank_ids[0]} for _ in range(80)]
                returned_rows += [{"bank_id": self.bank_ids[1]} for _ in range(20)]
                resp.json.return_value = returned_rows
                return resp
            resp.status_code = 404
            return resp

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            with patch("requests.get", side_effect=mock_get):
                result = legacy_verify_staging(
                    PROJECT_ROOT,
                    imported_csv=self.test_csv,
                    min_rows=1000,
                    require_service_role=True,
                )

        # The legacy verifier FAILS because only 2 out of 10 banks appeared in the 100-row slice
        self.assertFalse(result.passed)
        self.assertEqual(result.status, "FAIL")
        self.assertEqual(result.details.sample_banks_found, 2)
        self.assertEqual(result.details.sample_banks_checked, 10)
        self.assertTrue(any("Sampled banks from CSV not found" in err for err in result.errors))
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 2: Actual Fixed Verifier Detects All 10 Sampled Banks With Many Rows Each
    # -------------------------------------------------------------------------
    def test_02_fixed_verifier_detects_all_10_sampled_banks_with_many_rows(self):
        """
        Proves Requirement 1:
        When each bank has 80 rows in staging, querying `bank_id=eq.{bid}&limit=1`
        per sampled bank proves existence for all 10 banks without any truncation.
        """
        queried_banks = []

        def mock_get(url_arg, headers=None, timeout=None):
            resp = MagicMock()
            if "select=*&limit=1" in url_arg:
                resp.status_code = 200
                resp.headers = {"content-range": "0-0/356231"}
                return resp
            if "component,blood_group_canonical" in url_arg:
                resp.status_code = 200
                resp.json.return_value = [
                    {
                        "bank_id": self.bank_ids[0],
                        "state": "Delhi",
                        "bank_name": "Bank 1",
                        "component": "Whole Blood",
                        "blood_group_canonical": "O+",
                        "stock_count": "10",
                    }
                ]
                return resp
            if "bank_id=eq." in url_arg:
                bid = url_arg.split("bank_id=eq.")[1].split("&")[0]
                queried_banks.append(bid)
                resp.status_code = 200
                resp.json.return_value = [{"bank_id": bid}]
                return resp
            resp.status_code = 404
            return resp

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            with patch("requests.get", side_effect=mock_get):
                result = actual_verify_staging(
                    PROJECT_ROOT,
                    imported_csv=self.test_csv,
                    min_rows=1000,
                    require_service_role=True,
                )

        # All 10 sampled banks are successfully verified
        self.assertTrue(result.passed)
        self.assertEqual(result.status, "PASS")
        self.assertEqual(result.details.sample_banks_found, 10)
        self.assertEqual(result.details.sample_banks_checked, 10)
        self.assertEqual(len(result.errors), 0)
        self.assertEqual(len(queried_banks), 10)
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 3: Actual Fixed Verifier Correctly Detects Genuinely Missing Bank
    # -------------------------------------------------------------------------
    def test_03_fixed_verifier_detects_genuinely_missing_bank(self):
        """
        Proves Requirement 2:
        If a bank is genuinely absent from staging, the query returns `[]`.
        The verifier flags it as missing and marks verification as FAILED.
        """
        missing_bid = self.bank_ids[4]

        def mock_get(url_arg, headers=None, timeout=None):
            resp = MagicMock()
            if "select=*&limit=1" in url_arg:
                resp.status_code = 200
                resp.headers = {"content-range": "0-0/356231"}
                return resp
            if "component,blood_group_canonical" in url_arg:
                resp.status_code = 200
                resp.json.return_value = [
                    {
                        "bank_id": self.bank_ids[0],
                        "state": "Delhi",
                        "bank_name": "Bank 1",
                        "component": "Whole Blood",
                        "blood_group_canonical": "O+",
                        "stock_count": "10",
                    }
                ]
                return resp
            if "bank_id=eq." in url_arg:
                bid = url_arg.split("bank_id=eq.")[1].split("&")[0]
                resp.status_code = 200
                if bid == missing_bid:
                    resp.json.return_value = []  # NOT FOUND in staging
                else:
                    resp.json.return_value = [{"bank_id": bid}]
                return resp
            resp.status_code = 404
            return resp

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            with patch("requests.get", side_effect=mock_get):
                result = actual_verify_staging(
                    PROJECT_ROOT,
                    imported_csv=self.test_csv,
                    min_rows=1000,
                    require_service_role=True,
                )

        self.assertFalse(result.passed)
        self.assertEqual(result.status, "FAIL")
        self.assertEqual(result.details.sample_banks_found, 9)
        self.assertEqual(result.details.sample_banks_checked, 10)
        self.assertTrue(any(missing_bid in err for err in result.errors))
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 4: Existing Service-Role Requirement Remains Enforced
    # -------------------------------------------------------------------------
    def test_04_service_role_requirement_remains_strictly_enforced(self):
        """
        Proves Requirement 3:
        When `require_service_role=True`, the verifier strictly requires a JWT
        with role == 'service_role' and terminates immediately on anon or missing key.
        """
        # Missing key
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co"}, clear=True):
            if "SUPABASE_SERVICE_ROLE_KEY" in os.environ:
                del os.environ["SUPABASE_SERVICE_ROLE_KEY"]
            with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
                get_client(PROJECT_ROOT, require_service_role=True)
                mock_exit.assert_called_with(1)
                self.assertIn("SUPABASE_SERVICE_ROLE_KEY is strictly required", mock_stderr.getvalue())

        # Anon key
        anon_key = make_jwt("anon")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": anon_key}):
            with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
                get_client(PROJECT_ROOT, require_service_role=True)
                mock_exit.assert_called_with(1)
                self.assertIn("invalid role: 'anon'", mock_stderr.getvalue())

        # Valid service_role key succeeds
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            url, key = get_client(PROJECT_ROOT, require_service_role=True)
            self.assertEqual(url, "https://example.supabase.co")
            self.assertEqual(key, self.service_key)

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 5: Existing Post-Import Sanity Checks Intact
    # -------------------------------------------------------------------------
    def test_05_existing_post_import_sanity_checks_intact(self):
        """
        Proves Requirement 4:
        Threshold floor, negative stock count, bad canonical group, empty component,
        and invalid bank ID regex are all still strictly enforced.
        """
        # A. Row count below floor
        def mock_low_count(url_arg, headers=None, timeout=None):
            resp = MagicMock()
            if "select=*&limit=1" in url_arg:
                resp.status_code = 200
                resp.headers = {"content-range": "0-0/50"}
                return resp
            resp.status_code = 200
            resp.json.return_value = []
            return resp

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            with patch("requests.get", side_effect=mock_low_count):
                res = actual_verify_staging(PROJECT_ROOT, min_rows=1000, require_service_role=True)
                self.assertFalse(res.passed)
                self.assertTrue(any("below minimum sanity threshold" in err for err in res.errors))

        # B. Invalid row data (bad blood group, bad count)
        def mock_bad_data(url_arg, headers=None, timeout=None):
            resp = MagicMock()
            if "select=*&limit=1" in url_arg:
                resp.status_code = 200
                resp.headers = {"content-range": "0-0/10000"}
                return resp
            if "component,blood_group_canonical" in url_arg:
                resp.status_code = 200
                resp.json.return_value = [
                    {
                        "bank_id": "not_a_valid_bank_id",
                        "state": "Delhi",
                        "bank_name": "Bad Bank",
                        "component": "",
                        "blood_group_canonical": "INVALID_GROUP",
                        "stock_count": "-5",
                    }
                ]
                return resp
            resp.status_code = 200
            resp.json.return_value = []
            return resp

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            with patch("requests.get", side_effect=mock_bad_data):
                res = actual_verify_staging(PROJECT_ROOT, min_rows=1000, require_service_role=True)
                self.assertFalse(res.passed)
                self.assertTrue(any("invalid bank_id" in err for err in res.errors))
                self.assertTrue(any("non-numeric or negative" in err for err in res.errors))
                self.assertTrue(any("invalid blood_group_canonical" in err for err in res.errors))
                self.assertTrue(any("empty component" in err for err in res.errors))

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 6: Verification is Strictly Read-Only (Zero Mutation)
    # -------------------------------------------------------------------------
    def test_06_verification_is_strictly_read_only_zero_mutation(self):
        """
        Proves Requirement 5:
        `verify_staging` exclusively makes HTTP GET calls.
        No POST, PUT, PATCH, or DELETE requests are ever made.
        """
        def mock_get(url_arg, headers=None, timeout=None):
            resp = MagicMock()
            if "select=*&limit=1" in url_arg:
                resp.status_code = 200
                resp.headers = {"content-range": "0-0/356231"}
                return resp
            if "component,blood_group_canonical" in url_arg:
                resp.status_code = 200
                resp.json.return_value = [
                    {
                        "bank_id": self.bank_ids[0],
                        "state": "Delhi",
                        "bank_name": "Bank 1",
                        "component": "Whole Blood",
                        "blood_group_canonical": "O+",
                        "stock_count": "10",
                    }
                ]
                return resp
            if "bank_id=eq." in url_arg:
                bid = url_arg.split("bank_id=eq.")[1].split("&")[0]
                resp.status_code = 200
                resp.json.return_value = [{"bank_id": bid}]
                return resp
            resp.status_code = 404
            return resp

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": self.service_key}):
            with patch("requests.get", side_effect=mock_get), \
                 patch("requests.post") as mock_post, \
                 patch("requests.put") as mock_put, \
                 patch("requests.patch") as mock_patch, \
                 patch("requests.delete") as mock_delete:
                res = actual_verify_staging(
                    PROJECT_ROOT,
                    imported_csv=self.test_csv,
                    min_rows=1000,
                    require_service_role=True,
                )
                self.assertTrue(res.passed)
                mock_post.assert_not_called()
                mock_put.assert_not_called()
                mock_patch.assert_not_called()
                mock_delete.assert_not_called()

        self.assert_live_staging_untouched()


if __name__ == "__main__":
    unittest.main()
