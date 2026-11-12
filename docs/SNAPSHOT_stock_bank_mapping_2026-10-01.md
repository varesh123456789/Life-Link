---
name: stock-bank-mapping-snapshot
metadata:
  type: reference
  source: live Supabase project (read-only REST query via VITE_SUPABASE_ANON_KEY)
  date: 2026-10-01
  total_rows: 4005
  status: PRE-REPAIR SNAPSHOT
---

# SCHEMA & DATA SNAPSHOT: stock_bank_mapping

> **READ-ONLY SNAPSHOT:** Captured on 2026-10-01 prior to repairing legacy bank_id hashes.
> Preserves all 4005 historical mapping records from September 2026.
> Saved data files:
> - `docs/snapshots/stock_bank_mapping_snapshot_20261001.json`
> - `docs/snapshots/stock_bank_mapping_snapshot_20261001.csv`

## Table Summary
- **Table:** `public.stock_bank_mapping`
- **Total records:** 4005
- **Columns:**
  - `source_bank_id` (text): SHA-256 hash identifying National Blood Registry scraped bank
  - `blood_bank_id` (uuid): Foreign key referencing `public.blood_banks.id`
  - `match_method` (text): Mapping classification (e.g. `phone_state_unique`, `name_state_unique`)
  - `match_confidence` (text): Confidence level (`high`, `high_fallback`)

## Sample Records (First 5)
```json
[
  {
    "source_bank_id": "bank_138b52d2372f252e",
    "blood_bank_id": "b548d288-fbd3-40b9-a84d-f36c0fd078d7",
    "match_method": "name_state_unique",
    "match_confidence": "high"
  },
  {
    "source_bank_id": "bank_5aff6dc97c4ea955",
    "blood_bank_id": "4dc76b11-b581-4f44-857c-49bdc453ef22",
    "match_method": "name_state_unique",
    "match_confidence": "high"
  },
  {
    "source_bank_id": "bank_345df9449ef0f07e",
    "blood_bank_id": "6f086f23-9cc7-4c70-a2f3-5f630ca923d6",
    "match_method": "name_state_unique",
    "match_confidence": "high"
  },
  {
    "source_bank_id": "bank_676b2c5337cc334c",
    "blood_bank_id": "47dafc3d-d7ce-42fa-a99b-067c3fd656c6",
    "match_method": "name_state_unique",
    "match_confidence": "high"
  },
  {
    "source_bank_id": "bank_824fce2f79eba452",
    "blood_bank_id": "6da50416-adf5-406a-9256-42ac4297bafd",
    "match_method": "name_state_unique",
    "match_confidence": "high"
  }
]
```
