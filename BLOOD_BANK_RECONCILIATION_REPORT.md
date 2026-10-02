# Blood-Bank Reconciliation Report

**Prepared:** 2026-09-26 | **Status:** READ-ONLY — NO DB writes performed.

| Metric | Value |
|---|---|
| New CSV (`lifelink_blood_banks_clean.csv`) | 4641 |
| Existing Supabase (`public.blood_banks`) | 4615 |
| Difference | 26 |

## Results
| Category | Count |
|---|---|
| Exact matches (score ≥ 85) | 0 |
| Probable matches (50–84) | 4538 |
| Ambiguous (25–49) | 82 |
| Genuine new records (<25) | 21 |
| Missing from scrape (Supabase unmatched) | 82 |

## Critical Finding
26 record difference does NOT equal 26 new banks. Many differences are formatting (spacing/capitalization/abbreviation/address format/phone format). All probable/ambiguous pairs must be spot-checked before any insert.

## Recommended Action (PENDING YOUR APPROVAL)
1. Review `blood_banks_probable_matches.csv` and `blood_banks_ambiguous.csv`.
2. Confirm duplicates manually; do NOT replace Supabase `id`/`source_id` values.
3. Insert only confirmed genuine new banks (`blood_banks_new_records.csv`) with NEW UUIDs.
4. Do NOT delete missing-from-scrape records until review complete.

*Co-Authored-By: Claude Code <noreply@anthropic.com>*
🤖 Generated with [Claude Code](https://claude.com/claude-code)
