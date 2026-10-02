import sys
sys.path.insert(0, 'scripts')
from import_staging import SupabaseClient, load_env
from pathlib import Path

env = load_env(Path('.'))
c = SupabaseClient(env['VITE_SUPABASE_URL'], env['VITE_SUPABASE_ANON_KEY'])
staging = c.count('blood_stock_import_staging')
mapping = c.count('stock_bank_mapping')
banks = c.count('blood_banks')
print(f'Staging rows: {staging:,}')
print(f'Mapping rows: {mapping:,}')
print(f'Blood banks: {banks:,}')
