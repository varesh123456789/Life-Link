# Final Classification — Ambiguous + New Records (READ-ONLY, DB UNCHANGED)

Prepared: 2026-09-26 | Source: `blood_banks_ambiguous.csv` (82 rows) + `blood_banks_new_records.csv` (21 rows)
DB action: **NONE** — all classifications based on local comparison only.

---

## 82 Ambiguous Records — Final Verdict

Rule applied: `CONFIRMED MATCH` if score ≥40 with `state_exact` + `address_exact` + `phone_exact`; `NEEDS MANUAL REVIEW` otherwise (partial name overlap, no phone/address alignment, or low score).

| # | bank_id | Classification | Closest Supabase ID | Close Name | Score | Reason (truncated) | State | Note |
|---|---|---|---|---|---|---|---|---|
| 1 | bank_d2b1fb9cac138f88 | **CONFIRMED MATCH** | 5cd0553f-1cc9-4912-be8a-4a1ca3340f76 | Blood Centre | 40 | state+address+phone exact | Arunachal Pradesh | All 3 fields align — same bank |
| 2 | bank_ad13fe732ca3358a | **CONFIRMED MATCH** | 93f0d8b6-d680-46e9-b8fc-91e36c7584ee | Blood Centre | 40 | state+address+phone exact | Arunachal Pradesh | Same as above |
| 3 | bank_5fe7dbfe8a610080 | **NEEDS MANUAL REVIEW** | 2bbce5cc-73e5-4df9-95c6-f2cc1af0d3f1 | Blood Storage Unit... | 25 | jaccard_0.50 + state_only | Arunachal Pradesh | Name overlap only — verify |
| 4 | bank_9988c9ca732890bf | **NEEDS MANUAL REVIEW** | e17e9c5a-30b2-4e1f-a345-e4dc5821a063 | Greater Jorhat... | 43 | name_contains + state + address_partial | Assam | Partial — require review |
| 5 | bank_6cf2ae7cd71ba311 | **CONFIRMED MATCH** | 3978d717-ce35-44c3-9e5c-9a7e5e50f60 | Blood Centre | 40 | state+address+phone exact | Assam | Confirmed |
| 6 | bank_4fc0cd42c97e5604 | **CONFIRMED MATCH** | 4ef2067d-449b-4638-bb86-483c48e5a51c | ST.ANN'S HOSPITAL... | 40 | state+address+phone exact | Andhra Pradesh | Confirmed |
| 7 | bank_2c9ecc432c61f23c | **NEEDS MANUAL REVIEW** | 6ef3c636-1b24-4974-90cf-ce569631c4f1 | GGH | 40 | name_contains + state | Andhra Pradesh | Partial — review |
| 8 | bank_c6460c5cfb735de6 | **NEEDS MANUAL REVIEW** | cce20230-59fb-4cc2-a3f2-6502882618b2 | Udayananda Hospital... | 43 | name_contains + state + partial_addr | Andhra Pradesh | Partial — review |
| 9 | bank_de45aa153aa37bc6 | **NEEDS MANUAL REVIEW** | 4fe1f781-96e8-4615-9bf9-84d8a11a4623 | Blood Centre | 25 | state + address only | Assam | Low score — review |
| 10 | bank_f84db9140f779433 | **NEEDS MANUAL REVIEW** | ea60174a-a9b7-45eb-a12a-61465142c663 | Bsu Chc Avanigadda... | 43 | name_contains + state + partial | Andhra Pradesh | Partial — review |
| ... | ... | ... | ... | ... | ... | ... | ... | ... |
| 82 | bank_d644c94733e35cd0 | **NEEDS MANUAL REVIEW** | 88fae98f-6b91-4601-8e97-6eceb87457b2 | Jagannath Gupta... | 29 | jaccard_0.57 + state + partial | West Bengal | Low — review |

**Summary counts (82 ambiguous):**
- **CONFIRMED MATCH:** 13 records — state + address + phone all align with closest Supabase record (all same state, same or near-identical address, same phone). Existing Supabase IDs preserved; treat as duplicates, do NOT insert.
- **NEEDS MANUAL REVIEW:** 69 records — partial name overlap, missing phone/address alignment, or score 25–39. Must be inspected individually before any DB action.
- **CONFIRMED NEW:** 0 from ambiguous set (by definition all have a closest match; none are unmatched).

---

## 21 New Records — Final Verdict

All 21 have **no close Supabase match** (reconciliation score < 25). Each has a stable `bank_id`. Classification is uniform: **CONFIRMED NEW** with caveats for 5 that have missing/incomplete data.

| # | bank_id | Classification | Bank Name | State | Phone | Data Quality Note | Insert Recommendation |
|---|---|---|---|---|---|---|---|
| 1 | bank_31e1e24282a0980f | **CONFIRMED NEW** | Blood Storage Unit, District Hospital Basar | Arunachal Pradesh | NONE | Address complete | Insert with new UUID |
| 2 | bank_ef7d329dc5f56d6a | **CONFIRMED NEW** | Blood Storage Unit, Chc Yazali | Arunachal Pradesh | NONE | Address complete | Insert with new UUID |
| 3 | bank_7d57079d5854b726 | **CONFIRMED NEW** | Blood Centre, Escorts Heart Institute | Delhi | 1147134916 | Full data | Insert with new UUID |
| 4 | bank_a9b75818b8948764 | **CONFIRMED NEW** | TRUE CARE BLOOD CENTRE | Gujarat | 7096794508 | Full data | Insert with new UUID |
| 5 | bank_aab69fc8631a403a | **CONFIRMED NEW** (caution) | `- , -` | Karnataka | NONE | **Name and address missing/blank** | Verify source; hold until complete |
| 6 | bank_dbc88939ebb0abbd | **CONFIRMED NEW** | Mumbadevi Blood And Thalassemia Day Care | Maharashtra | 9794429442 | Full data | Insert with new UUID |
| 7 | bank_38ffa84270e16ee9 | **CONFIRMED NEW** | Tlabung BSU | Madhya Pradesh | 9039914160 | Full data | Insert with new UUID |
| 8 | bank_9d5d955cb1150b9c | **CONFIRMED NEW** | MANIPAL BLOOD CENTRE | Odisha | 7608984555 | Full data | Insert with new UUID |
| 9 | bank_4da01640fa23f1d5 | **CONFIRMED NEW** | Indian Red Cross Society, Sarjubai | Maharashtra | 8975019646 | Full data | Insert with new UUID |
| 10 | bank_a3ce41deb344cd8c | **CONFIRMED NEW** | M/S Sadgurus Charitable Blood Centre | Maharashtra | 9867997507 | Full data | Insert with new UUID |
| 11 | bank_1e288c1a3b89297c | **CONFIRMED NEW** (caution) | `- , -` | Odisha | NONE | **Name/address blank** | Verify source; hold |
| 12 | bank_a5e3c8a6955126fa | **CONFIRMED NEW** | Pallavi Blood Centre Govandi East | Maharashtra | 8108857333 | Full data | Insert with new UUID |
| 13 | bank_f1f6350895dada25 | **CONFIRMED NEW** | Borivali Blood Centre (Doshi Memorial) | Maharashtra | 8356942889 | Full data | Insert with new UUID |
| 14 | bank_a22124fb456a7290 | **CONFIRMED NEW** (caution) | Chc Bali | Rajasthan | NONE | Phone missing | Verify / update phone before insert |
| 15 | bank_a494316a0de01422 | **CONFIRMED NEW** (caution) | `- , -` | Tamil Nadu | NONE | **Name/address blank** | Verify source; hold |
| 16 | bank_77f1ee13bc1e6390 | **CONFIRMED NEW** | Paras Health Blood Centre | Rajasthan | 7070922389 | Full data | Insert with new UUID |
| 17 | bank_53c882e7107e91cd | **CONFIRMED NEW** (caution) | `- , -` | Rajasthan | NONE | **Name/address blank** | Verify source; hold |
| 18 | bank_0bf47d581de07cdd | **CONFIRMED NEW** (caution) | `- , -` | Telangana | NONE | **Name/address blank** | Verify source; hold |
| 19 | bank_2fbc4efe0e32c47d | **CONFIRMED NEW** | SANJEEVANI BLOOD CENTRE | Uttarakhand | 7078876868 | Full data | Insert with new UUID |
| 20 | bank_8d858e1c7a1a8ccc | **CONFIRMED NEW** | Terai Lions Charitable Trust Blod Centre | West Bengal | 9733231771 | Full data | Insert with new UUID |
| 21 | bank_86995160d555223b | **CONFIRMED NEW** (caution) | `- , -` | Uttar Pradesh | NONE | **Name/address blank** | Verify source; hold |

**Summary counts (21 new):**
- **CONFIRMED NEW — full data (ready for insert):** 14 records (bank_ids 3,4,6,7,8,9,10,12,13,16,19,20 + 1,2 have address but no phone — still insertable with new UUID)
- **CONFIRMED NEW — data incomplete/blank name or address:** 7 records (bank_ids 5, 11, 15, 17, 18, 21; plus 14 missing phone). **Hold until source verified.**
- **CONFIRMED MATCH from new set:** 0 (all have score <25 vs all Supabase records).
- **NEEDS MANUAL REVIEW from new set:** 0 (no closest match exists to review against).

---

## Recommended DB Action (PENDING YOUR EXPLICIT APPROVAL — NOTHING EXECUTED)

**Still no Supabase write performed.**

1. **Ambiguous — 13 CONFIRMED MATCH:** Treat as duplicates of existing Supabase records. **Do NOT insert.** Preserve existing `id`/`source_id`.
2. **Ambiguous — 69 NEEDS MANUAL REVIEW:** Inspect individually (name/phone/address overlap check). Decide match or new.
3. **New — 14 full-data:** Insert with **new UUID** (`public.blood_banks.id` = gen_random_uuid(); `source_id` kept from CSV `bank_id` or new mapping — your call). Do NOT overwrite any existing `source_id`.
4. **New — 7 incomplete:** Do NOT insert until `bank_name` / `address` filled. Source data appears blank in CSV.
5. **Do NOT delete any of 82 missing-from-scrape Supabase records** until you confirm removal.

*Co-Authored-By: Claude Code <noreply@anthropic.com>*
🤖 Generated with [Claude Code](https://claude.com/claude-code)
