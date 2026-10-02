"""
Verification Script for Production Stock Bank Mapping Repair
Checks all Step 3 requirements against live Supabase data.
"""

import json
import urllib.request
import urllib.parse
from pathlib import Path

PROJECT_ROOT = Path(r"d:\CEP\CEP\lifelink-app")

env = dict(l.strip().split('=', 1) for l in (PROJECT_ROOT / ".env").read_text(encoding="utf-8").splitlines() if '=' in l and not l.startswith('#'))
url, key = env['VITE_SUPABASE_URL'], env['VITE_SUPABASE_ANON_KEY']
headers = {'apikey': key, 'Authorization': f'Bearer {key}'}

def get(path):
    full_url = f"{url}/rest/v1/{path}"
    req = urllib.request.Request(full_url, headers=headers)
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode("utf-8"))

def get_count(table):
    full_url = f"{url}/rest/v1/{table}?select=count"
    req = urllib.request.Request(full_url, headers={**headers, "Prefer": "count=exact", "Range-Unit": "items", "Range": "0-0"})
    with urllib.request.urlopen(req) as resp:
        cr = resp.headers.get("Content-Range", "")
        if "/" in cr:
            return int(cr.split("/")[1])
    return 0

print("=" * 70)
print("PRODUCTION REPAIR VERIFICATION")
print("=" * 70)

# 1. Total Mapping Count
total_mappings = get_count("stock_bank_mapping")
print(f"1. stock_bank_mapping row count: {total_mappings:,}")

# 2. Fetch all mappings to check duplicates and staging matches
print("\nFetching mappings...")
mappings = []
offset = 0
limit = 1000
while True:
    batch = get(f"stock_bank_mapping?select=source_bank_id,blood_bank_id,match_method,match_confidence&limit={limit}&offset={offset}")
    if not batch:
        break
    mappings.extend(batch)
    if len(batch) < limit:
        break
    offset += limit

print(f"Total mappings retrieved: {len(mappings)}")

# 3. Duplicate checks
source_ids = [m['source_bank_id'] for m in mappings]
bb_ids = [m['blood_bank_id'] for m in mappings]

dup_sources = len(source_ids) - len(set(source_ids))
dup_bbs = len(bb_ids) - len(set(bb_ids))

print(f"2. Duplicate source_bank_ids: {dup_sources} (Expected: 0)")
print(f"3. Duplicate blood_bank_ids:  {dup_bbs} (Expected: 0)")

# 4. Safdarjung Hospital Verification
safdarjung_bb_id = "5b953d98-a6e7-43b0-a079-568a17e6a6b8"
safdarjung_map = [m for m in mappings if m['blood_bank_id'] == safdarjung_bb_id]

print(f"\n4. Safdarjung Blood Bank Verification (ID: {safdarjung_bb_id}):")
if safdarjung_map:
    sid = safdarjung_map[0]['source_bank_id']
    method = safdarjung_map[0]['match_method']
    print(f"   Mapped source_bank_id: {sid} (Method: {method})")
    
    # Query live stock for Safdarjung
    stg_rows = get(f"blood_stock_import_staging?bank_id=eq.{sid}&select=component,blood_group_canonical,stock_count,last_updated")
    total_units = sum(int(r.get('stock_count') or 0) for r in stg_rows)
    print(f"   Live staging stock rows: {len(stg_rows)}")
    print(f"   Total live units:        {total_units}")
    prbc_a = [r['stock_count'] for r in stg_rows if r.get('component') == 'Packed Red Blood Cells' and r.get('blood_group_canonical') == 'A+']
    if prbc_a:
        print(f"   Packed Red Blood Cells (A+): {prbc_a[0]} units")
else:
    print("   ERROR: Safdarjung Hospital Blood Bank NOT mapped!")

# 5. First 15 Directory Blood Banks Verification
print("\n5. First 15 Directory Blood Banks Verification:")
cache_file = PROJECT_ROOT / ".system_staging_banks_cache.json"
cache = json.loads(cache_file.read_text(encoding="utf-8"))
first_15 = cache["blood_banks"][:15]

map_dict = {m['blood_bank_id']: m['source_bank_id'] for m in mappings}
page1_mapped = 0
page1_with_stock = 0

for b in first_15:
    bid = b['id']
    sid = map_dict.get(bid)
    if sid:
        page1_mapped += 1
        stg = get(f"blood_stock_import_staging?bank_id=eq.{sid}&select=stock_count")
        units = sum(int(r.get('stock_count') or 0) for r in stg)
        if units > 0:
            page1_with_stock += 1
        print(f"   [{b.get('state')}] {b.get('name')[:35]} -> {sid} -> {units} units ({len(stg)} items)")
    else:
        print(f"   [{b.get('state')}] {b.get('name')[:35]} -> NOT MAPPED")

print(f"\nPage 1 mapped:     {page1_mapped} / 15 ({page1_mapped/15*100:.1f}%)")
print(f"Page 1 with stock: {page1_with_stock} / 15 ({page1_with_stock/15*100:.1f}%)")

print("=" * 70)
