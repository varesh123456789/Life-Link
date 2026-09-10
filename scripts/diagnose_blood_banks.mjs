// scripts/diagnose_blood_banks.mjs
// One-off diagnostic: what does the anon key actually see on the live
// Supabase project for the blood_banks table? Run with:
//   node --env-file=.env scripts/diagnose_blood_banks.mjs
//
// (Or `node scripts/diagnose_blood_banks.mjs` if VITE_SUPABASE_URL and
// VITE_SUPABASE_ANON_KEY are already in the environment.)
//
// This does NOT modify the DB. It only reads.

import { createClient } from '@supabase/supabase-js';

// Best-effort .env loader for plain `node` invocations.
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

async function safe(label, fn) {
  try {
    const { data, error, count } = await fn();
    if (error) {
      console.log(`[${label}] ERROR: ${error.message} (code: ${error.code})`);
      return null;
    }
    const len = Array.isArray(data) ? data.length : (data ? 1 : 0);
    console.log(`[${label}] OK — ${len} row(s) returned${count != null ? `, count=${count}` : ''}`);
    if (Array.isArray(data) && data.length > 0) {
      const sample = data[0];
      const cols = Object.keys(sample);
      console.log(`  columns: ${cols.join(', ')}`);
      // Show a few useful fields if present
      if ('verified' in sample) {
        const verifiedCount = data.filter((r) => r.verified === true).length;
        console.log(`  verified=true rows: ${verifiedCount} / ${data.length}`);
      }
      console.log(`  sample: ${JSON.stringify({
        id: sample.id,
        name: sample.name,
        state: sample.state,
        city: sample.city,
        verified: sample.verified,
      })}`);
    }
    return data;
  } catch (err) {
    console.log(`[${label}] EXCEPTION: ${err.message}`);
    return null;
  }
}

async function main() {
  console.log('--- anon-key diagnostic on', url, '---\n');

  // 1. The exact query the requester dashboard runs
  await safe(
    "from('blood_banks').select('id,name,state,district,city,address,pincode,phone,category,component_enabled,verified').eq('verified', true)",
    () => supabase
      .from('blood_banks')
      .select('id,name,state,district,city,address,pincode,phone,category,component_enabled,verified', { count: 'exact' })
      .eq('verified', true)
      .limit(5)
  );

  console.log('');

  // 2. Same table, no filter, head-only count
  await safe(
    "from('blood_banks').select('id', { count: 'exact', head: true })",
    () => supabase
      .from('blood_banks')
      .select('id', { count: 'exact', head: true })
  );

  console.log('');

  // 3. Unfiltered sample (will tell us if RLS hides everything)
  await safe(
    "from('blood_banks').select('id, name, verified').limit(5)",
    () => supabase
      .from('blood_banks')
      .select('id, name, verified')
      .limit(5)
  );

  console.log('');

  // 4. Check for a 'hospitals' table in case the naming differs
  await safe(
    "from('hospitals').select('id, name, verified').limit(5)",
    () => supabase
      .from('hospitals')
      .select('id, name, verified')
      .limit(5)
  );

  console.log('');

  // 5. get_public_stats — the homepage already calls this
  await safe(
    "rpc('get_public_stats')",
    () => supabase.rpc('get_public_stats')
  );

  console.log('');

  // 6. Schema probe: ask for a definitely-wrong column. Postgres error
  // messages for undefined_column list nearby columns from the table, which
  // tells us the real schema even when the table is empty. READ-ONLY.
  await safe(
    "from('blood_banks').select('__nonexistent_column__') (intentional, to read error message)",
    () => supabase.from('blood_banks').select('__nonexistent_column__').limit(1)
  );
}

main();
