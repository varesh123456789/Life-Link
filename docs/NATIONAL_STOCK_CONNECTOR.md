# National Blood Stock Connector & Daily Refresh System

> **Automated, production-safe daily stock ingestion pipeline connecting National Blood Registry stock figures to Supabase `blood_stock_import_staging`.**

---

## 1. System Architecture

The connector runs an automated, multi-gate pipeline where destructive operations (deleting and replacing staging data) are **strictly gated** behind pre-import validation and post-import verification:

```text
┌─────────────────────────────────────────────────────────────┐
│ 1. SCRAPE (scrape_national_stock.py)                        │
│    - Fetches data from National Blood Registry API          │
│    - Scrapes all 36 Indian states / UTs                     │
│    - Generates blood_stock_scraped.csv                      │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ 2. VALIDATE SAFETY GUARD (validate_stock.py)                │
│    - Non-empty & valid CSV headers                          │
│    - Bank IDs match 'bank_<16hex>' format                   │
│    - Canonical groups in {A+, A-, B+, B-, AB+, AB-, O+, ...}│
│    - Components match standard clinical terminology         │
│    - Min States threshold (>= 30 states/UTs)                │
│    - Min Banks threshold (>= 3,000 unique banks)            │
│    - Min Stock Rows threshold (>= 75,000 rows)              │
│    - Max Staging Drop check (<= 20% drop from current DB)   │
└──────────────────────────────┬──────────────────────────────┘
                               │
               ┌───────────────┴───────────────┐
         [FAIL / BREACH]                 [ALL PASS]
               │                               │
               ▼                               ▼
┌─────────────────────────────┐ ┌─────────────────────────────┐
│ REJECT & ABORT              │ │ 3. IMPORT (import_staging)  │
│ - Zero database changes     │ │ - Batch DELETE per bank_id  │
│ - Existing staging untouched│ │ - Batch INSERT 500 rows/req │
│ - Artifacts saved           │ │ - Target: staging table     │
└─────────────────────────────┘ └──────────────┬──────────────┘
                                               │
                                               ▼
┌─────────────────────────────────────────────────────────────┐
│ 4. POST-IMPORT VERIFICATION (verify_staging.py)             │
│    - Reads live staging count via Supabase REST API         │
│    - Samples random banks from CSV to verify presence       │
│    - Confirms numeric non-negative stock counts             │
└──────────────────────────────┬──────────────────────────────┘
                               │
                               ▼
┌─────────────────────────────────────────────────────────────┐
│ 5. RUN MONITORING & ARTIFACTS (run_connector.py)            │
│    - Writes reports/latest_run.json & reports/run_<id>.json │
│    - Publishes markdown table to GITHUB_STEP_SUMMARY        │
│    - Uploads CSV and JSON logs as workflow artifacts        │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Daily Schedule

* **Cron Schedule:** `0 22 * * *` (22:00 UTC daily)
* **India Standard Time (IST):** **03:30 AM IST** daily
* **Rationale:**
  * National blood bank registry daily hospital transactions typically finish reporting between 00:00 and 02:30 AM IST.
  * Running at 03:30 AM IST ensures complete daily figures during minimum server load and zero user interference.

---

## 3. GitHub Actions Setup & Required Secrets

The pipeline is defined in `.github/workflows/daily-stock-refresh.yml`.

### Required GitHub Repository Secrets

Configure the following under **Settings → Secrets and variables → Actions**:

| Secret Name | Value | Purpose |
| :--- | :--- | :--- |
| `SUPABASE_URL` *(or `VITE_SUPABASE_URL`)* | `https://<project-ref>.supabase.co` | REST endpoint for staging import and verification |
| `SUPABASE_KEY` *(or `VITE_SUPABASE_ANON_KEY`)* | Supabase anon key or service role key | Authorization header for REST operations |

*Note: The workflow safely accepts either the `SUPABASE_*` or `VITE_SUPABASE_*` naming convention.*

---

## 4. Production Safety Guard & Validation Thresholds

The existing staging table holds **~103,640 rows** across **~4,209 unique blood banks**. To prevent an incomplete or corrupted scrape from replacing good production data, the safety guard enforces:

| Threshold | Value | Rationale |
| :--- | :--- | :--- |
| `min_states` | **30 states/UTs** | India has 36 states/UTs. Allows minor transient downtime on remote island territories, but halts if major states fail. |
| `min_banks` | **3,000 unique banks** | Baseline is 4,209 banks (~71% threshold). Halts if scraper aborted early. |
| `min_rows` | **75,000 rows** | Baseline is 103,640 rows (~72% threshold). Prevents truncated scrapes. |
| `max_drop_pct` | **20.0%** | Rejects any dataset whose total row count drops by more than 20% compared to the live staging count. |
| Bank ID format | `^bank_[0-9a-f]{16}$` | 100% of IDs must match the deterministic SHA-256 hash schema. |
| Canonical Groups | Strict whitelist | `{A+, A-, B+, B-, AB+, AB-, O+, O-, Oh+, Oh-}`. |
| Non-negative count | `>= 0` | All stock counts must be valid non-negative integers. |

---

## 5. Failure Behavior & Safeguards

When any validation or network gate fails:
1. **Zero Database Modifications:** Neither DELETE nor INSERT is ever invoked against Supabase.
2. **Existing Stock Untouched:** The pre-existing 103,640 staging records remain 100% active and queryable by users.
3. **Artifacts Retained:** Both the failed CSV (if produced) and `reports/latest_run.json` containing the exact error reasons are uploaded as GitHub Actions artifacts.
4. **Non-Zero Exit Code:** The step exits with code `2` (safety rejection) or `1` (system error), failing the GitHub Action run and notifying the engineering team.

---

## 6. Operations & Troubleshooting Guide

### How to Manually Trigger a Run
1. Go to **GitHub → Actions → Daily National Blood Stock Refresh**.
2. Click **Run workflow**.
3. Options:
   * **Simulate without modifying Supabase staging (Dry Run):** Check to test scraping and validation safely.
   * **Target state (optional):** Enter a specific state (e.g. `Delhi`) to test a single region.
   * **Bypass dataset validation (EMERGENCY OVERRIDE ONLY):** Force-import in extraordinary circumstances.

### How to Inspect a Failed Run
1. Open the failed GitHub Actions run.
2. Review the **Summary** tab to read the generated status table answering:
   * *Was today's stock data actually accepted into production?*
   * *What happened during today's stock refresh?*
3. Download the workflow artifact (`national-stock-refresh-artifacts-...`) to inspect:
   * `reports/latest_run.json` (contains structured `failure_reasons` array)
   * `blood_stock_scraped.csv` (inspect the raw data scraped before failure)

### How to Safely Rerun a Scrape
If a run failed due to a transient National Blood Registry portal outage:
```bash
# 1. Test in dry-run mode first:
python scripts/run_connector.py --dry-run

# 2. Or validate an existing downloaded CSV locally before pushing:
python scripts/validate_stock.py --csv blood_stock_scraped.csv

# 3. Import only when validation confirms PASS:
python scripts/run_connector.py --import-only --csv blood_stock_scraped.csv
```
