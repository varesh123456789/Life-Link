# Stock Unmapped Resolution Report — 11 Records (READ-ONLY, NO DB CHANGE)

Prepared: 2026-09-26 | Source: `lifelink_blood_stock_clean.csv` (103,810 rows) + reconciliation of 4,630 DB records
Status: **DRY-RUN — NO INSERT/UPDATE/DELETE EXECUTED** | DB unchanged at 4,630

---

## 1. The 6 HOLD Records (BLANK Source)

| bank_id | State | Name (clean CSV) | Address | Phone | DB Cross-Check | Verdict |
|---|---|---|---|---|---|---|
| `bank_aab69fc8631a403a` | Karnataka | `-, -` | (empty) | (empty) | source_id **not present** in 4,630; no matching `name`/`address`; name literally "-, -" | **NO LEGITIMATE LINK** |
| `bank_1e288c1a3b89297c` | Odisha | `-, -` | (empty) | (empty) | same — absent from DB; blank fields prevent any reliable mapping | **NO LEGITIMATE LINK** |
| `bank_a494316a0de01422` | Tamil Nadu | `-, -` | (empty) | (empty) | same | **NO LEGITIMATE LINK** |
| `bank_53c882e7107e91cd` | Rajasthan | `-, -` | (empty) | (empty) | same | **NO LEGITIMATE LINK** |
| `bank_0bf47d581de07cdd` | Telangana | `-, -` | (empty) | (empty) | same | **NO LEGITIMATE LINK** |
| `bank_86995160d555223b` | Uttar Pradesh | `-, -` | (empty) | (empty) | same | **NO LEGITIMATE LINK** |

**Reason no fake bank created:** The source dataset explicitly records `bank_name = "-, -"` and empty `address`/`phone`. Inventing a name, address, or UUID would fabricate a bank. No existing Supabase bank can be reliably linked because the identifying fields are missing — linking by `state` alone would be a guess (multiple banks per state).

**Stock impact:** 20 + 30 + 40 = **90 stock rows** affected (from counts). These must either be excluded from import or the source data must be corrected.

---

## 2. The 5 Unconfirmed / Ambiguous Records

All 5 come from the `blood_banks_ambiguous.csv` reconciliation (scores 25–43). None have a confirmed match in the 4,630 DB.

| bank_id | Closest DB Match | Score | Reasons | Verdict |
|---|---|---|---|---|
| `bank_d2b1fb9cac138f88` | `5cd0553f...` (Blood Centre) | 40 | state+address+phone exact — **but match was classified ambiguous in reconciliation**; requires verification | **DO NOT INSERT** — confirm duplicate vs new |
| `bank_9988c9ca732890bf` | `e17e9c5a...` (Greater Jorhat Lions...) | 43 | name_contains + state + partial_addr | **DO NOT INSERT** — manual review |
| `bank_c6460c5cfb735de6` | `cce20230...` (Udayananda Hospital...) | 43 | name_contains + state + partial_addr | **DO NOT INSERT** — manual review |
| `bank_de45aa153aa37bc6` | `4fe1f781...` (Blood Centre) | 25 | state + address only; no name/phone alignment | **DO NOT INSERT** — too low |
| `bank_f84db9140f779433` | `ea60174a...` (Bsu Chc Avanigadda...) | 43 | name_contains + state + partial_addr | **DO NOT INSERT** — manual review |

**Why not insert:** Each could be (a) a duplicate of an existing bank with formatting differences, or (b) genuinely new. Without manual confirmation, inserting creates either a duplicate or an unverified entry. The instruction requires **zero guessed mappings**.

---

## 3. Cross-Check Against Current DB (4,630 records)

Method: check `source_id` presence + exact `name`/`address` comparison.

- **6 HOLD:** `source_id` absent from all 4,630; `name` = literal "-, -" — impossible to match.
- **5 Unconfirmed:** `source_id` absent; closest DB name has partial overlap but not exact — could be formatting variation or different bank.

**No proposed SQL for any of 11.** All rows require source-side resolution or manual review.

---

## 4. Proposed SQL — NONE SAFE TO EXECUTE

```sql
-- NOT EXECUTED — NO SAFE INSERTS FOR ANY OF 11
-- 6 HOLD: source data is defective (blank). Resolve source first.
-- 5 UNCONFIRMED: ambiguous reconciliation. Confirm match/duplicate manually.
```

---

## 5. Stock Impact (103,810 total)

- **Mapped (valid DB link):** 103,810 − 170 = **103,640** (all 4,209 unique bank_ids that have a DB match, including 4,198 direct + others via clean CSV mapping)
- **Unmapped / ambiguous (this file):** **170 stock rows** (for 11 bank_ids)
- **No duplicate pairs found**

---

## 6. Files Produced

- `stock_unmapped_11.csv` — 170 stock rows with complete fields + resolution class
- `BLOOD_STOCK_DRYRUN_REPORT.md` — mapping methodology
- `FINAL_CLASSIFICATION_REPORT.md` — reconciliation of 82 ambiguous + 21 new
- `insert_15.sql` — audit of already-executed 15 blood_banks insert (verified, 4,630 count)

---

*No database modifications for these 11. Existing 4,630 unchanged. blood_stock import NOT executed.*
Co-Authored-By: Claude Code <noreply@anthropic.com>
🤖 Generated with Claude Code
