// scripts/seed/verify-seed-blood-banks.mjs
//
// After the user applies the seed (either via SQL or CSV), run this to
// confirm the live DB now has the expected data:
//
//   node --env-file=.env scripts/seed/verify-seed-blood-banks.mjs
//
// If you don't pass --env-file, this also reads .env via dotenv if installed.
// Read-only. Safe to run as many times as you like.

import { createClient } from '@supabase/supabase-js';

// Try to load .env via dotenv if it's installed; fall back to ambient env.
//   When using `node --env-file=.env ...` (Node 20.6+), this is unnecessary.
try {
  const dotenv = await import('dotenv');
  dotenv.config();
} catch {
  // dotenv not installed; rely on --env-file or ambient env
}

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}

const supabase = createClient(url, key);

const main = async () => {
  // 1. Total row count
  const all = await supabase
    .from('blood_banks')
    .select('id', { count: 'exact', head: true });
  console.log('Total rows in public.blood_banks:', all.count);
  if (all.error) {
    console.error('Error:', all.error.message);
    return;
  }

  // 2. Verified row count (this is what the requester picker uses)
  const verified = await supabase
    .from('blood_banks')
    .select('id', { count: 'exact', head: true })
    .eq('verified', true);
  console.log('Rows with verified = true:', verified.count);

  // 3. Sample 3 verified rows to confirm shape
  const sample = await supabase
    .from('blood_banks')
    .select('id, source_id, name, state, district, city, verified, latitude, longitude')
    .eq('verified', true)
    .order('source_id', { ascending: true })
    .limit(3);
  console.log('\nSample rows:');
  console.log(JSON.stringify(sample.data, null, 2));

  // 4. Per-state distribution
  const byState = await supabase
    .from('blood_banks')
    .select('state')
    .eq('verified', true);
  if (byState.data) {
    const counts = {};
    byState.data.forEach((r) => {
      if (r.state) counts[r.state] = (counts[r.state] || 0) + 1;
    });
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8);
    console.log('\nTop 8 states by facility count:');
    sorted.forEach(([s, c]) => console.log(`  ${c.toString().padStart(4)}  ${s}`));
  }

  // 5. Sanity: does the requester picker's exact query work now?
  const pickerQuery = await supabase
    .from('blood_banks')
    .select('id, name, state, district, city, address, pincode, phone, component_enabled, verified')
    .eq('verified', true)
    .order('name', { ascending: true })
    .limit(5);
  console.log('\nRequester picker query (this is what fails when DB is empty):');
  console.log('  rows returned:', pickerQuery.data?.length);
  console.log('  error:', pickerQuery.error?.message || '(none)');

  // 6. Confirm public.hospitals view exists and has rows (required for the RPC layer)
  const hospitals = await supabase
    .from('hospitals')
    .select('id', { count: 'exact', head: true });
  console.log('\npublic.hospitals view (required by create_blood_request RPC):');
  console.log('  rows:', hospitals.count, ' err:', hospitals.error?.message || '(none)');

  // 7. Confirm get_public_stats now works
  const stats = await supabase.rpc('get_public_stats');
  console.log('\nget_public_stats result:');
  console.log('  ', JSON.stringify(stats.data));
  console.log('  error:', stats.error?.message || '(none)');
};

main();
