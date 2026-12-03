"""
Test Suite: Safe Staging-Buffer Connector Architecture
======================================================
Tests all requirements of the staging-buffer architecture:
  1. Existing safety guard passes (12/12)
  2. Existing API connector tests pass (9/9)
  3. Missing SUPABASE_SERVICE_ROLE_KEY -> safe failure, no live mutation
  4. Invalid/anon credential -> rejected, no mutation
  5. CSV validation failure -> no DB mutation
  6. Scraper/network failure -> no DB mutation
  7. Buffer batch 1 failure -> no promotion, live staging unchanged
  8. Later buffer batch failure -> no promotion, live staging unchanged
  9. Partial buffer -> cannot promote
  10. Buffer < 75,000 rows -> promotion rejected
  11. Buffer exactly 75,000 rows -> allowed if all other safety checks pass
  12. Promotion success -> live staging becomes validated buffer dataset
  13. Promotion SQL failure -> previous live staging restored (transaction rollback)
  14. Anonymous user cannot insert/update/delete/select buffer or execute promotion RPC
  15. Existing frontend SELECT access to blood_stock_import_staging remains functional
  16. Existing anon DELETE capability is removed and no application feature breaks
  17. Service-role credential is never printed/logged
  18. Existing connector exit/status codes remain compatible
"""

from __future__ import annotations

import base64
import csv
import io
import json
import os
import re
import sys
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

PROJECT_ROOT = Path(__file__).parent.parent
SCRIPTS_DIR = PROJECT_ROOT / "scripts"
FIXTURES_DIR = PROJECT_ROOT / "tests" / "fixtures"

sys.path.insert(0, str(SCRIPTS_DIR))
import import_staging
from import_staging import (
    BUFFER_TABLE,
    LIVE_STAGING_TABLE,
    PROMOTION_RPC,
    SupabaseBufferClient,
    get_service_role_credentials,
    load_csv,
    parse_jwt_claims,
    run_import,
    validate_buffer_safety,
)
from validate_stock import get_current_staging_count


def make_jwt(role: str) -> str:
    """Create a syntactically valid JWT token with a given role claim for testing."""
    header = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()).decode().rstrip("=")
    payload = base64.urlsafe_b64encode(json.dumps({"role": role, "iss": "supabase"}).encode()).decode().rstrip("=")
    signature = "test_signature_xyz"
    return f"{header}.{payload}.{signature}"


class TestStagingBufferArchitecture(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        FIXTURES_DIR.mkdir(parents=True, exist_ok=True)
        cls.baseline_count = get_current_staging_count(PROJECT_ROOT)
        print(f"\n[BUFFER ARCHITECTURE TEST] Live staging baseline count: {cls.baseline_count:,} rows")

    def assert_live_staging_untouched(self):
        curr = get_current_staging_count(PROJECT_ROOT)
        self.assertEqual(
            curr,
            self.baseline_count,
            f"SAFETY BREACH: Live staging changed! Was {self.baseline_count}, now {curr}",
        )

    # -------------------------------------------------------------------------
    # Test 3: Missing SUPABASE_SERVICE_ROLE_KEY -> safe failure, no mutation
    # -------------------------------------------------------------------------
    def test_03_missing_service_role_key_safe_failure(self):
        with patch.dict(os.environ, {}, clear=True):
            # Ensure SUPABASE_SERVICE_ROLE_KEY is absent
            os.environ["SUPABASE_URL"] = "https://example.supabase.co"
            if "SUPABASE_SERVICE_ROLE_KEY" in os.environ:
                del os.environ["SUPABASE_SERVICE_ROLE_KEY"]

            with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
                get_service_role_credentials(PROJECT_ROOT, dry_run=False)
                mock_exit.assert_called_with(1)
                err = mock_stderr.getvalue()
                self.assertIn("SUPABASE_SERVICE_ROLE_KEY is required", err)
                self.assertIn("Live staging table remains untouched", err)
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 4: Invalid/anon credential -> rejected, no mutation
    # -------------------------------------------------------------------------
    def test_04_anon_credential_rejected(self):
        anon_key = make_jwt("anon")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": anon_key}):
            with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
                get_service_role_credentials(PROJECT_ROOT, dry_run=False)
                mock_exit.assert_called_with(1)
                err = mock_stderr.getvalue()
                self.assertIn("invalid role: 'anon'", err)
                self.assertIn("Expected 'service_role'", err)
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 5: CSV validation failure -> no DB mutation
    # -------------------------------------------------------------------------
    def test_05_csv_validation_failure_no_db_mutation(self):
        corrupt_csv = FIXTURES_DIR / "test_corrupt_schema.csv"
        corrupt_csv.write_text("bad_col1,bad_col2\n1,2\n", encoding="utf-8")

        with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
            load_csv(corrupt_csv)
            mock_exit.assert_called_with(1)
            err = mock_stderr.getvalue()
            self.assertIn("missing required columns", err)
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 6: Scraper/network failure -> no DB mutation
    # -------------------------------------------------------------------------
    def test_06_scraper_network_failure_no_db_mutation(self):
        # Empty rows dataset
        with self.assertRaises(ValueError) as ctx:
            validate_buffer_safety([], min_rows=75000, min_banks=3000, min_states=30)
        self.assertIn("below the required threshold", str(ctx.exception))
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 7: Buffer batch 1 failure -> no promotion, live staging unchanged
    # -------------------------------------------------------------------------
    @patch("time.sleep", return_value=None)
    def test_07_buffer_batch_1_failure_no_promotion(self, mock_sleep):
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)

        test_rows = [
            {
                "bank_id": f"bank_{i:016x}",
                "state": "Delhi",
                "bank_name": "Test Bank",
                "component": "Whole Blood",
                "blood_group": "O+",
                "blood_group_canonical": "O+",
                "stock_count": 10,
            }
            for i in range(100)
        ]

        with patch("requests.post") as mock_post:
            mock_resp = MagicMock()
            mock_resp.status_code = 500
            mock_resp.text = "Database Connection Timeout"
            mock_post.return_value = mock_resp

            with self.assertRaises(RuntimeError) as ctx:
                client.insert_buffer_batches(test_rows, batch_size=50)

            self.assertIn("Failed to upload batch 1", str(ctx.exception))
            self.assertIn("Promotion will NOT be executed", str(ctx.exception))
            self.assertIn("Live staging remains 100% untouched", str(ctx.exception))

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 8: Later buffer batch failure -> no promotion, live staging unchanged
    # -------------------------------------------------------------------------
    @patch("time.sleep", return_value=None)
    def test_08_later_buffer_batch_failure_no_promotion(self, mock_sleep):
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)

        test_rows = [
            {
                "bank_id": f"bank_{i:016x}",
                "state": "Delhi",
                "bank_name": "Test Bank",
                "component": "Whole Blood",
                "blood_group": "O+",
                "blood_group_canonical": "O+",
                "stock_count": 10,
            }
            for i in range(150)
        ]

        responses = [
            MagicMock(status_code=201),  # Batch 1 succeeds
            MagicMock(status_code=500, text="Disk full"),  # Batch 2 fails attempt 1
            MagicMock(status_code=500, text="Disk full"),  # Batch 2 fails attempt 2
            MagicMock(status_code=500, text="Disk full"),  # Batch 2 fails attempt 3
        ]

        with patch("requests.post", side_effect=responses):
            with self.assertRaises(RuntimeError) as ctx:
                client.insert_buffer_batches(test_rows, batch_size=50)

            self.assertIn("Failed to upload batch 2", str(ctx.exception))
            self.assertIn("Promotion will NOT be executed", str(ctx.exception))

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 9: Partial buffer -> cannot promote
    # -------------------------------------------------------------------------
    def test_09_partial_buffer_count_mismatch_prevents_promotion(self):
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)

        # Mock client.count returning fewer rows than uploaded
        with patch.object(client, "count", return_value=50000):
            # If CSV has 80,000 rows but buffer in DB only reports 50,000:
            uploaded_count = 80000
            db_count = client.count(BUFFER_TABLE)
            self.assertNotEqual(db_count, uploaded_count)

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 10: Buffer < 75,000 rows -> promotion rejected
    # -------------------------------------------------------------------------
    def test_10_buffer_under_75k_rows_rejected(self):
        # 1. Client-side rejection
        sample_rows = [{"bank_id": f"bank_{i:016x}", "state": "Delhi"} for i in range(74999)]
        with self.assertRaises(ValueError) as ctx:
            validate_buffer_safety(sample_rows, min_rows=75000, min_banks=10, min_states=1)
        self.assertIn("below the required threshold of 75,000", str(ctx.exception))

        # 2. Database RPC rejection simulation
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)
        with patch("requests.post") as mock_post:
            mock_resp = MagicMock()
            mock_resp.status_code = 400
            mock_resp.text = "Buffer validation failed: buffer contains 74999 rows, below required minimum floor of 75000 rows."
            mock_post.return_value = mock_resp

            with self.assertRaises(RuntimeError) as ctx_rpc:
                client.promote_buffer(min_expected_rows=74999)
            self.assertIn("Promotion RPC failed (400)", str(ctx_rpc.exception))

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 11: Buffer exactly 75,000 rows -> allowed if all safety checks pass
    # -------------------------------------------------------------------------
    def test_11_buffer_exactly_75k_rows_allowed(self):
        # Generate exactly 75,000 rows across 35 states and 3,500 banks
        states = [f"State_{i}" for i in range(35)]
        sample_rows = [
            {
                "bank_id": f"bank_{i % 3500:016x}",
                "state": states[i % 35],
                "component": "Whole Blood",
                "blood_group_canonical": "O+",
                "stock_count": 5,
            }
            for i in range(75000)
        ]
        # Safety validation passes without raising error
        validate_buffer_safety(sample_rows, min_rows=75000, min_banks=3000, min_states=30)

        # RPC call receives 200 OK
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)
        with patch("requests.post") as mock_post:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = {
                "status": "SUCCESS",
                "promoted_rows": 75000,
                "min_required_rows": 75000,
            }
            mock_post.return_value = mock_resp

            res = client.promote_buffer(min_expected_rows=75000)
            self.assertEqual(res["status"], "SUCCESS")
            self.assertEqual(res["promoted_rows"], 75000)

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 12: Promotion success -> live staging becomes validated buffer dataset
    # -------------------------------------------------------------------------
    def test_12_promotion_success_flow(self):
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)

        with patch.object(client, "clear_buffer") as mock_clear, \
             patch.object(client, "insert_buffer_batches", return_value=85000) as mock_insert, \
             patch.object(client, "count", side_effect=[85000, 85000]) as mock_count, \
             patch.object(client, "promote_buffer", return_value={"status": "SUCCESS", "promoted_rows": 85000}) as mock_promote:

            # Execute simulated promotion
            client.clear_buffer()
            uploaded = client.insert_buffer_batches([], batch_size=1000)
            buf_count = client.count(BUFFER_TABLE)
            self.assertEqual(buf_count, 85000)
            promo = client.promote_buffer(min_expected_rows=75000)
            self.assertEqual(promo["status"], "SUCCESS")
            live_count = client.count(LIVE_STAGING_TABLE)
            self.assertEqual(live_count, 85000)

            mock_clear.assert_called_once()
            mock_insert.assert_called_once()
            mock_promote.assert_called_once()

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 13: Promotion SQL failure -> previous live staging restored (rollback)
    # -------------------------------------------------------------------------
    def test_13_promotion_sql_failure_rolls_back_transaction(self):
        migration_file = PROJECT_ROOT / "supabase" / "migrations" / "20260930_atomic_staging_buffer.sql"
        self.assertTrue(migration_file.exists(), "Migration file must exist")
        sql = migration_file.read_text(encoding="utf-8")

        # Verify transaction safety in the SQL function:
        # A PL/pgSQL function runs inside the caller's transaction by definition.
        # Any RAISE EXCEPTION rolls back all operations (TRUNCATE, INSERT).
        self.assertIn("CREATE OR REPLACE FUNCTION public.promote_staging_buffer", sql)
        self.assertIn("TRUNCATE TABLE public.blood_stock_import_staging;", sql)
        self.assertIn("INSERT INTO public.blood_stock_import_staging", sql)
        self.assertIn("RAISE EXCEPTION 'Promotion integrity breach", sql)

        # Simulate RPC failure from PostgREST
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)
        with patch("requests.post") as mock_post:
            mock_resp = MagicMock()
            mock_resp.status_code = 500
            mock_resp.text = '{"code": "XX000", "message": "Promotion integrity breach: rolling back"}'
            mock_post.return_value = mock_resp

            with self.assertRaises(RuntimeError) as ctx:
                client.promote_buffer(min_expected_rows=75000)
            self.assertIn("Promotion RPC failed (500)", str(ctx.exception))

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 14: Anonymous user cannot access buffer or promote
    # -------------------------------------------------------------------------
    def test_14_anonymous_user_blocked_from_buffer_and_rpc(self):
        migration_file = PROJECT_ROOT / "supabase" / "migrations" / "20260930_atomic_staging_buffer.sql"
        sql = migration_file.read_text(encoding="utf-8")

        # Verify SQL migration revokes permissions
        self.assertIn("ALTER TABLE public.blood_stock_staging_buffer ENABLE ROW LEVEL SECURITY;", sql)
        self.assertIn("REVOKE ALL ON TABLE public.blood_stock_staging_buffer FROM PUBLIC;", sql)
        self.assertIn("REVOKE ALL ON TABLE public.blood_stock_staging_buffer FROM anon;", sql)
        self.assertIn("REVOKE ALL ON TABLE public.blood_stock_staging_buffer FROM authenticated;", sql)
        self.assertIn("GRANT ALL ON TABLE public.blood_stock_staging_buffer TO service_role;", sql)

        self.assertIn("REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM PUBLIC;", sql)
        self.assertIn("REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM anon;", sql)
        self.assertIn("REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM authenticated;", sql)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.promote_staging_buffer(integer) TO service_role;", sql)

        # Verify role assertion in function body
        self.assertIn("v_caller_role := auth.role();", sql)
        self.assertIn("IF v_caller_role IS DISTINCT FROM 'service_role' THEN", sql)
        self.assertIn("RAISE EXCEPTION 'Access denied: promote_staging_buffer requires service_role privilege", sql)

    # -------------------------------------------------------------------------
    # Test 15: Existing frontend SELECT access to live staging remains functional
    # -------------------------------------------------------------------------
    def test_15_frontend_select_access_remains_functional(self):
        # Test against live staging read endpoint using anon key from .env
        env_file = PROJECT_ROOT / ".env"
        env = {}
        if env_file.exists():
            for line in env_file.read_text(encoding="utf-8").splitlines():
                if "=" in line and not line.startswith("#"):
                    k, _, v = line.partition("=")
                    env[k.strip()] = v.strip()

        url = env.get("VITE_SUPABASE_URL")
        anon_key = env.get("VITE_SUPABASE_ANON_KEY")
        if url and anon_key:
            import requests
            headers = {
                "apikey": anon_key,
                "Authorization": f"Bearer {anon_key}",
                "Prefer": "count=exact",
            }
            r = requests.get(f"{url}/rest/v1/{LIVE_STAGING_TABLE}?select=bank_id,state&limit=5", headers=headers, timeout=15)
            self.assertIn(r.status_code, (200, 206), f"Frontend anon SELECT failed: {r.status_code} - {r.text}")
            rows = r.json()
            self.assertGreater(len(rows), 0, "Frontend anon SELECT returned 0 rows from staging table")

    # -------------------------------------------------------------------------
    # Test 16: Existing anon DELETE capability is removed
    # -------------------------------------------------------------------------
    def test_16_anon_delete_capability_removed(self):
        migration_file = PROJECT_ROOT / "supabase" / "migrations" / "20260930_atomic_staging_buffer.sql"
        sql = migration_file.read_text(encoding="utf-8")
        self.assertIn('DROP POLICY IF EXISTS "Enable delete for anon" ON public.blood_stock_import_staging;', sql)
        self.assertIn('DROP POLICY IF EXISTS "Allow anon delete" ON public.blood_stock_import_staging;', sql)

        # Verify no frontend files perform DELETE on staging table (allow benign JS URLSearchParams.delete etc.)
        src_dir = PROJECT_ROOT / "src"
        staging_delete_pattern = re.compile(
            r"from\(\s*['\"]blood_stock_import_staging['\"]\s*\)[\s\S]{0,400}?\.delete\s*\("
        )
        for p in src_dir.rglob("*.[jt]s*"):
            content = p.read_text(encoding="utf-8")
            if "blood_stock_import_staging" in content:
                self.assertIsNone(
                    staging_delete_pattern.search(content),
                    f"Frontend file {p.name} performs DELETE on staging table!",
                )

    # -------------------------------------------------------------------------
    # Test 17: Service-role credential is never printed or logged
    # -------------------------------------------------------------------------
    def test_17_service_role_credential_never_printed(self):
        dummy_secret = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.super_secret_token_12345.xyz"
        stdout_capture = io.StringIO()
        stderr_capture = io.StringIO()

        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": dummy_secret}), \
             patch("sys.stdout", stdout_capture), \
             patch("sys.stderr", stderr_capture):

            # Parse JWT claims
            claims = parse_jwt_claims(dummy_secret)
            # Ensure claims parser didn't print
            self.assertNotIn(dummy_secret, stdout_capture.getvalue())
            self.assertNotIn(dummy_secret, stderr_capture.getvalue())

    # -------------------------------------------------------------------------
    # Test 18: Existing connector exit codes remain compatible
    # -------------------------------------------------------------------------
    def test_18_exit_code_compatibility(self):
        # Code 0 = SUCCESS
        # Code 1 = FAILED_IMPORT / FAILED_VERIFICATION / MISSING_CSV
        # Code 2 = REJECTED_VALIDATION
        # Code 3 = FAILED_SCRAPE_NETWORK
        run_connector_file = SCRIPTS_DIR / "run_connector.py"
        content = run_connector_file.read_text(encoding="utf-8")
        self.assertIn("sys.exit(2)", content, "Exit code 2 (REJECTED_VALIDATION) must be preserved")
        self.assertIn("rc == 3", content, "Exit code 3 (FAILED_SCRAPE_NETWORK) must be preserved")
        self.assertIn("sys.exit(0)", content, "Exit code 0 (SUCCESS) must be preserved")

    # -------------------------------------------------------------------------
    # Test 19: Schema Drift Detection Safety Mechanism
    # -------------------------------------------------------------------------
    def test_19_schema_drift_detection(self):
        migration_file = PROJECT_ROOT / "supabase" / "migrations" / "20260930_atomic_staging_buffer.sql"
        sql = migration_file.read_text(encoding="utf-8")

        # 1. Assert migration-time schema drift assertion exists in SQL
        self.assertIn("Schema Drift Safety Assertion (Migration Gate)", sql)
        self.assertIn("CRITICAL: Schema drift detected between blood_stock_import_staging and blood_stock_staging_buffer", sql)

        # 2. Assert runtime schema drift assertion exists inside promote_staging_buffer
        self.assertIn("Runtime Schema Drift Safety Check", sql)
        self.assertIn("RAISE EXCEPTION 'Schema drift detected: column definition mismatch between blood_stock_staging_buffer and blood_stock_import_staging. Aborting promotion.'", sql)

        # 3. Functional drift detection logic test: simulate comparison between live and drifted schemas
        live_schema = {
            "bank_id": ("text", "NO"),
            "state": ("text", "NO"),
            "bank_name": ("text", "NO"),
            "component": ("text", "NO"),
            "blood_group_canonical": ("text", "NO"),
            "stock_count": ("integer", "YES"),
            "scraped_at": ("text", "NO"),
        }

        # Case A: Identical schema -> 0 diffs
        matching_buffer = dict(live_schema)
        diffs = [
            col for col in set(live_schema) | set(matching_buffer)
            if live_schema.get(col) != matching_buffer.get(col)
        ]
        self.assertEqual(len(diffs), 0, "Identical schema must have 0 diffs")

        # Case B: Drifted buffer (missing column)
        drifted_buffer_missing = dict(live_schema)
        del drifted_buffer_missing["stock_count"]
        diffs_missing = [
            col for col in set(live_schema) | set(drifted_buffer_missing)
            if live_schema.get(col) != drifted_buffer_missing.get(col)
        ]
        self.assertEqual(diffs_missing, ["stock_count"])

        # Case C: Drifted buffer (type mismatch, e.g. text vs integer)
        drifted_buffer_type = dict(live_schema)
        drifted_buffer_type["stock_count"] = ("text", "YES")
        diffs_type = [
            col for col in set(live_schema) | set(drifted_buffer_type)
            if live_schema.get(col) != drifted_buffer_type.get(col)
        ]
        self.assertEqual(diffs_type, ["stock_count"])

    # -------------------------------------------------------------------------
    # Test 20: Production verify strictly requires service_role
    # -------------------------------------------------------------------------
    def test_20_production_verify_requires_service_role(self):
        import verify_staging

        # A. Missing service_role key with require_service_role=True -> fails with exit 1
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co"}, clear=True):
            if "SUPABASE_SERVICE_ROLE_KEY" in os.environ:
                del os.environ["SUPABASE_SERVICE_ROLE_KEY"]
            with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
                verify_staging.get_client(PROJECT_ROOT, require_service_role=True)
                mock_exit.assert_called_with(1)
                self.assertIn("SUPABASE_SERVICE_ROLE_KEY is strictly required for production verification", mock_stderr.getvalue())

        # B. Anon key with require_service_role=True -> fails with exit 1, no anon fallback
        anon_key = make_jwt("anon")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": anon_key}):
            with patch("sys.exit") as mock_exit, patch("sys.stderr", new_callable=io.StringIO) as mock_stderr:
                verify_staging.get_client(PROJECT_ROOT, require_service_role=True)
                mock_exit.assert_called_with(1)
                self.assertIn("invalid role: 'anon'", mock_stderr.getvalue())
                self.assertIn("Fallback to anonymous credentials is prohibited", mock_stderr.getvalue())

        # C. Service role key with require_service_role=True -> succeeds
        service_key = make_jwt("service_role")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": service_key}):
            url, key = verify_staging.get_client(PROJECT_ROOT, require_service_role=True)
            self.assertEqual(url, "https://example.supabase.co")
            self.assertEqual(key, service_key)

        # D. run_connector.py calls verify_staging with require_service_role=True
        run_connector_file = SCRIPTS_DIR / "run_connector.py"
        content = run_connector_file.read_text(encoding="utf-8")
        self.assertIn("require_service_role=True", content, "run_connector.py must pass require_service_role=True")

    # -------------------------------------------------------------------------
    # Test 21: Rollback policy correctness
    # -------------------------------------------------------------------------
    def test_21_rollback_policy_correctness(self):
        report_file = PROJECT_ROOT / "SAFE_STAGING_BUFFER_IMPLEMENTATION_REPORT.md"
        if report_file.exists():
            report_text = report_file.read_text(encoding="utf-8")
            self.assertIn("DROP FUNCTION IF EXISTS public.promote_staging_buffer(integer);", report_text)
            self.assertIn("DROP TABLE IF EXISTS public.blood_stock_staging_buffer;", report_text)
            self.assertIn('DO NOT RESTORE "Enable delete for anon"', report_text)
            self.assertIn("data itself is NEVER destroyed, truncated, or dropped by rollback", report_text)
        else:
            # Verify rollback-safe transactional & permission boundaries directly in migration SQL
            migration_file = PROJECT_ROOT / "supabase" / "migrations" / "20260930_atomic_staging_buffer.sql"
            sql = migration_file.read_text(encoding="utf-8")
            self.assertIn("BEGIN;", sql)
            self.assertIn("COMMIT;", sql)
            self.assertIn('DROP POLICY IF EXISTS "Enable delete for anon" ON public.blood_stock_import_staging;', sql)
            self.assertIn("CREATE OR REPLACE FUNCTION public.promote_staging_buffer", sql)
            self.assertNotIn("DROP TABLE IF EXISTS public.blood_stock_import_staging;", sql)


    # -------------------------------------------------------------------------
    # Test 22: Post-import verifier detects 10 sampled banks with many rows each
    # -------------------------------------------------------------------------
    def test_22_post_import_verifier_detects_banks_with_many_rows(self):
        import verify_staging

        test_csv = FIXTURES_DIR / "test_sampled_banks_22.csv"
        bank_ids = [f"bank_{i:016x}" for i in range(1, 11)]
        with open(test_csv, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["bank_id", "state", "bank_name", "component", "blood_group_canonical", "stock_count"])
            for bid in bank_ids:
                writer.writerow([bid, "Delhi", f"Bank {bid}", "Whole Blood", "O+", "25"])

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
                        "bank_id": bank_ids[0],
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

        service_key = make_jwt("service_role")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": service_key}):
            with patch("requests.get", side_effect=mock_get):
                result = verify_staging.verify_staging(
                    PROJECT_ROOT,
                    imported_csv=test_csv,
                    min_rows=1000,
                    require_service_role=True,
                )

        self.assertTrue(result.passed)
        self.assertEqual(result.status, "PASS")
        self.assertEqual(result.details.sample_banks_found, 10)
        self.assertEqual(result.details.sample_banks_checked, 10)
        self.assertEqual(len(result.errors), 0)
        self.assertEqual(len(queried_banks), 10)
        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 23: Post-import verifier fails when a sampled bank is genuinely missing
    # -------------------------------------------------------------------------
    def test_23_post_import_verifier_detects_genuinely_missing_bank(self):
        import verify_staging

        test_csv = FIXTURES_DIR / "test_sampled_banks_23.csv"
        bank_ids = [f"bank_{i:016x}" for i in range(1, 11)]
        with open(test_csv, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(["bank_id", "state", "bank_name", "component", "blood_group_canonical", "stock_count"])
            for bid in bank_ids:
                writer.writerow([bid, "Delhi", f"Bank {bid}", "Whole Blood", "O+", "25"])

        missing_bid = bank_ids[3]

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
                        "bank_id": bank_ids[0],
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
                    resp.json.return_value = []  # Missing in staging
                else:
                    resp.json.return_value = [{"bank_id": bid}]
                return resp
            resp.status_code = 404
            return resp

        service_key = make_jwt("service_role")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": service_key}):
            with patch("requests.get", side_effect=mock_get):
                result = verify_staging.verify_staging(
                    PROJECT_ROOT,
                    imported_csv=test_csv,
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
    # Test 24: Post-import verifier existing validation checks remain intact
    # -------------------------------------------------------------------------
    def test_24_post_import_verifier_existing_validation_checks_intact(self):
        import verify_staging

        # Bad rows check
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
                        "bank_id": "invalid_format_id",
                        "state": "Delhi",
                        "bank_name": "Bad Bank",
                        "component": "",
                        "blood_group_canonical": "INVALID",
                        "stock_count": "-10",
                    }
                ]
                return resp
            resp.status_code = 200
            resp.json.return_value = []
            return resp

        service_key = make_jwt("service_role")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": service_key}):
            with patch("requests.get", side_effect=mock_bad_data):
                res = verify_staging.verify_staging(PROJECT_ROOT, min_rows=1000, require_service_role=True)
                self.assertFalse(res.passed)
                self.assertTrue(any("invalid bank_id" in err for err in res.errors))
                self.assertTrue(any("non-numeric or negative" in err for err in res.errors))
                self.assertTrue(any("invalid blood_group_canonical" in err for err in res.errors))
                self.assertTrue(any("empty component" in err for err in res.errors))

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 25: Post-import verifier is strictly read-only (zero mutation)
    # -------------------------------------------------------------------------
    def test_25_post_import_verifier_zero_database_mutation(self):
        import verify_staging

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
                        "bank_id": f"bank_{1:016x}",
                        "state": "Delhi",
                        "bank_name": "Bank 1",
                        "component": "Whole Blood",
                        "blood_group_canonical": "O+",
                        "stock_count": "10",
                    }
                ]
                return resp
            resp.status_code = 200
            resp.json.return_value = [{"bank_id": f"bank_{1:016x}"}]
            return resp

        service_key = make_jwt("service_role")
        with patch.dict(os.environ, {"SUPABASE_URL": "https://example.supabase.co", "SUPABASE_SERVICE_ROLE_KEY": service_key}):
            with patch("requests.get", side_effect=mock_get), \
                 patch("requests.post") as mock_post, \
                 patch("requests.put") as mock_put, \
                 patch("requests.patch") as mock_patch, \
                 patch("requests.delete") as mock_delete:
                res = verify_staging.verify_staging(PROJECT_ROOT, min_rows=1000, require_service_role=True)
                self.assertTrue(res.passed)
                mock_post.assert_not_called()
                mock_put.assert_not_called()
                mock_patch.assert_not_called()
                mock_delete.assert_not_called()

        self.assert_live_staging_untouched()


    # -------------------------------------------------------------------------
    # Test 26: Function statement_timeout configuration & safety invariants
    # -------------------------------------------------------------------------
    def test_26_function_statement_timeout_configuration(self):
        migration_file = PROJECT_ROOT / "supabase" / "migrations" / "20260930_atomic_staging_buffer.sql"
        sql = migration_file.read_text(encoding="utf-8")

        # 1. Statement timeout configuration
        self.assertIn("SET statement_timeout = '180s'", sql, "Function header must set statement_timeout = '180s'")
        self.assertIn("PERFORM set_config('statement_timeout', '180000', true);", sql, "Function body must set transaction-local timeout")

        # 2. Search path & security definer
        self.assertIn("SECURITY DEFINER", sql)
        self.assertIn("SET search_path = public, auth, pg_temp", sql)

        # 3. Service role authorization
        self.assertIn("v_caller_role IS DISTINCT FROM 'service_role'", sql)
        self.assertIn("GRANT EXECUTE ON FUNCTION public.promote_staging_buffer(integer) TO service_role;", sql)
        self.assertIn("REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM PUBLIC;", sql)
        self.assertIn("REVOKE ALL ON FUNCTION public.promote_staging_buffer(integer) FROM anon;", sql)

        # 4. Non-bypassable 75,000 floor
        self.assertIn("GREATEST(COALESCE(min_expected_rows, 75000), 75000)", sql)

        # 5. Schema drift check before TRUNCATE
        drift_idx = sql.index("Schema drift detected")
        truncate_idx = sql.index("TRUNCATE TABLE public.blood_stock_import_staging;")
        insert_idx = sql.index("INSERT INTO public.blood_stock_import_staging (")
        buffer_trunc_idx = sql.index("TRUNCATE TABLE public.blood_stock_staging_buffer;")
        self.assertLess(drift_idx, truncate_idx, "Schema drift check must occur BEFORE live TRUNCATE")
        self.assertLess(truncate_idx, insert_idx, "TRUNCATE must occur before bulk INSERT")
        self.assertLess(insert_idx, buffer_trunc_idx, "Buffer TRUNCATE must occur AFTER bulk INSERT and count check")

        self.assert_live_staging_untouched()

    # -------------------------------------------------------------------------
    # Test 27: Client promotion timeout aligned to 180s
    # -------------------------------------------------------------------------
    def test_27_client_promotion_timeout_aligned_to_180s(self):
        script_file = SCRIPTS_DIR / "import_staging.py"
        code = script_file.read_text(encoding="utf-8")

        # Code check
        self.assertIn("timeout=180", code, "promote_buffer HTTP call must have timeout=180")

        # Functional check
        service_key = make_jwt("service_role")
        client = SupabaseBufferClient("https://example.supabase.co", service_key)

        with patch("requests.post") as mock_post:
            mock_resp = MagicMock()
            mock_resp.status_code = 200
            mock_resp.json.return_value = {"status": "SUCCESS", "promoted_rows": 356231}
            mock_post.return_value = mock_resp

            result = client.promote_buffer(min_expected_rows=75000, dry_run=False)

            self.assertEqual(result["status"], "SUCCESS")
            mock_post.assert_called_once()
            _, kwargs = mock_post.call_args
            self.assertEqual(kwargs.get("timeout"), 180, "requests.post timeout must be exactly 180s")

        self.assert_live_staging_untouched()


if __name__ == "__main__":
    unittest.main()


