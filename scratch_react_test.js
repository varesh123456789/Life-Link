import fs from 'fs';
import { createClient } from '@supabase/supabase-js';

const env = fs.readFileSync('.env', 'utf-8').split('\n').reduce((acc, line) => {
  const [key, val] = line.split('=');
  if (key && val) acc[key.trim()] = val.trim();
  return acc;
}, {});

const supabase = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);

async function run() {
  // Mock currentBankIds as the first 15 banks
  const { data: banks } = await supabase.from('blood_banks').select('id,name').not('name', 'eq', '-, -').order('name').limit(15);
  const currentBankIds = banks.map(b => b.id);
  console.log("Banks:", currentBankIds.length);

  const { data: mappings, error: mapErr } = await supabase
    .from('stock_bank_mapping')
    .select('blood_bank_id, source_bank_id')
    .in('blood_bank_id', currentBankIds);
    
  if (mapErr) console.error("MapErr", mapErr);
  console.log("Mappings:", mappings.length);

  const mappedSourceIds = mappings.map(m => m.source_bank_id).filter(Boolean);

  const { data: stagingData, error: stgErr } = await supabase
    .from('blood_stock_import_staging')
    .select('bank_id, component, blood_group, blood_group_canonical, stock_count, last_updated')
    .in('bank_id', mappedSourceIds);

  if (stgErr) console.error("StgErr", stgErr);
  console.log("StagingData rows:", stagingData.length);
  console.log("First mapping:", mappings[0]);
  console.log("First staging row:", stagingData[0]);
  
  const srcToBloodId = {};
  mappings.forEach(m => {
    srcToBloodId[m.source_bank_id] = m.blood_bank_id;
  });
  
  const map = {};
  stagingData.forEach(row => {
    const bid = srcToBloodId[row.bank_id];
    if (bid) {
      if (!map[bid]) map[bid] = { total: 0 };
      map[bid].total += Number(row.stock_count) || 0;
    }
  });
  console.log("Populated map keys:", Object.keys(map).length);
}

run();
