# Production Workflow Execution Report: Step 3

**Date:** 2026-09-30  
**Workflow:** Daily e-RaktKosh Stock Refresh  
**Run ID:** [36751240342](https://github.com/varesh123456789/Life-Link/actions/runs/36751240342)  
**Target Commit:** `6952aa7fc630195860ad762498e7beec844f622d` (`HEAD == origin/main`)  
**Trigger:** `workflow_dispatch` (`dry_run: false`, `state: ""`, `skip_validation: false`)  
**Conclusion:** `failure` (Atomic rollback preserved live staging; halted at promotion)

---

## 1. Executive Summary

During Step 3, the production pipeline was dispatched to execute a full nationwide scrape, validation, buffer staging, and atomic promotion.

- **Scrape:** Successfully scraped **356,209 stock rows** across **4,661 blood banks** and 35 states/UTs.
- **Validation:** All dataset consistency checks and national coverage invariants **PASSED**.
- **Buffer Upload:** 100% of rows (**356,209**) were uploaded to `public.blood_stock_staging_buffer` and verified.
- **Atomic Promotion:** Failed with PostgreSQL error `57014` (`canceling statement due to statement timeout`).
- **Database Safety & Integrity:** The PostgreSQL transaction rolled back cleanly. **Zero data corruption or loss occurred.**
  - Live staging table `blood_stock_import_staging` remains at **356,231 rows** and is actively serving frontend traffic.
  - Shadow buffer table `blood_stock_staging_buffer` holds the complete **356,209 rows** ready for promotion.

---

## 2. Pipeline Execution Metrics

| Stage | Expected / Invariant | Actual Result | Status |
| :--- | :--- | :--- | :--- |
| **Commit Alignment** | `6952aa7fc630195860ad762498e7beec844f622d` | `6952aa7fc630195860ad762498e7beec844f622d` | **PASS** |
| **Scraper** | $\ge 30$ states, $\ge 3,000$ banks, $\ge 75,000$ rows | 35 states, 4,661 banks, 356,209 rows | **PASS** |
| **Validation Gates** | CSV schema, ID regex, canonical groups, $\le 20\%$ drop | All checks passed; 0% drop vs baseline | **PASS** |
| **Buffer Upload** | Exact match with scraped CSV | 356,209 rows uploaded in 357 chunks | **PASS** |
| **Buffer Verification** | In-database row count == 356,209 | Exact count: `356,209` rows verified in DB | **PASS** |
| **Atomic Promotion** | Clean swap into `blood_stock_import_staging` | Error `57014` (statement timeout) | **FAIL** |
| **Post-Import Verification** | Verified against live staging | Skipped due to promotion failure | **SKIPPED** |
| **Live Table Protection** | No partial writes or data loss on error | Live staging untouched at 356,231 rows | **PASS** |

---

## 3. Detailed Stage Analysis

### 3.1 Scraper Execution
- **Runtime:** ~2m 40s
- **Output File:** `blood_stock_scraped.csv` (356,209 rows)
- **Coverage:**
  - States with active stock: 35
  - States with 0 reported stock on portal: Dadra & Nagar Haveli (0), Lakshadweep (0)
  - Top states by volume: Uttar Pradesh (52,835 rows), Andhra Pradesh (32,488 rows), Maharashtra (29,327 rows), Tamil Nadu (26,781 rows), Rajasthan (24,403 rows).

### 3.2 Validation & Safety Guards
- **Structure:** CSV headers valid (`bank_id`, `state`, `bank_name`, `component`, `blood_group`, `blood_group_canonical`, `stock_count`, `last_updated`, `scraped_at`).
- **Identifiers:** 4,661 unique banks matching regex `^bank_[0-9a-f]{16}$`.
- **Canonicals:** All components and blood groups match canonical validation sets.
- **Safety Floor:** 356,209 rows far exceeds the $\ge 75,000$ minimum threshold.

### 3.3 Buffer Staging (`blood_stock_staging_buffer`)
- **Authentication:** Authenticated via `SUPABASE_SERVICE_ROLE_KEY` with verified `service_role` claims.
- **Batching:** 357 batches of 1,000 rows each completed via PostgREST bulk insert.
- **Count Check:** Direct database verification confirmed exact count of `356,209` rows in the buffer.

### 3.4 Promotion RPC (`promote_staging_buffer`)
- **Invoked Call:** `POST /rest/v1/rpc/promote_staging_buffer` with `{"min_expected_rows": 75000}`.
- **Result:** HTTP 500
- **PostgreSQL Error:**
  ```json
  {"code":"57014","details":null,"hint":null,"message":"canceling statement due to statement timeout"}
  ```
- **Execution Lifecycle:** PostgreSQL terminated the statement when the timeout timer expired, and rolled back the transaction.

---

## 4. Root Cause Analysis: PostgreSQL Error 57014

Although `20260930_atomic_staging_buffer.sql` included:
```sql
SET statement_timeout = '180s'
...
PERFORM set_config('statement_timeout', '180000', true);
```
the statement was canceled after ~8–15 seconds due to PostgreSQL and PostgREST interaction rules:

1. **Top-Level Query Timer:**  
   PostgREST receives the HTTP RPC request and executes a top-level SQL query:
   ```sql
   SELECT * FROM public.promote_staging_buffer(min_expected_rows := 75000);
   ```
   PostgreSQL starts the statement timeout timer the instant the top-level query is received.

2. **In-Flight Timer Immutability:**  
   In PostgreSQL, changing `statement_timeout` (either via function declaration attributes or `set_config()`) inside an executing function applies to *nested subsequent statements*, but does **not** reset or extend the timer already running for the calling top-level statement.

3. **Supabase Role-Level Defaults:**  
   Supabase configures a low default `statement_timeout` (typically 8s to 15s) on the `service_role` and `authenticator` roles. Because bulk-inserting 356,000 rows between physical tables on cloud storage takes ~18–25 seconds, the top-level timer expires before completion.

---

## 5. Remediation Plan

To allow the atomic promotion to complete under PostgREST, configure the timeout on the executing roles in Supabase.

### Step 1: Execute in Supabase SQL Editor
Run the following SQL snippet in the Supabase Dashboard SQL Editor for project `mnyogjtdcmjeslbnvbsg`:

```sql
-- 1. Increase statement timeout for service_role and authenticator to 180 seconds (3 minutes)
ALTER ROLE service_role SET statement_timeout = '180s';
ALTER ROLE authenticator SET statement_timeout = '180s';

-- 2. Notify PostgREST to reload role configuration
NOTIFY pgrst, 'reload config';
```

### Step 2: Verification of Role Configuration
Run this query in the SQL Editor to confirm the new timeout is active:

```sql
SELECT rolname, rolconfig 
FROM pg_roles 
WHERE rolname IN ('service_role', 'authenticator');
```
*Expected output: both roles should display `statement_timeout=180s` in their `rolconfig`.*

### Step 3: Trigger Atomic Promotion
Because **356,209 rows are already safely preserved in `blood_stock_staging_buffer`**, the promotion can be executed directly without re-scraping:

```sql
-- Execute promotion directly in SQL Editor or via workflow
SELECT public.promote_staging_buffer(75000);
```

### Step 4: Confirm Live Table Count
```sql
SELECT count(*) FROM public.blood_stock_import_staging;
-- Expected: 356,209 rows
```
