import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const jsonPath = path.join(__dirname, '../public/data/blood_banks.json');
const raw = fs.readFileSync(jsonPath, 'utf8');
const data = JSON.parse(raw);
const banks = data.bloodBanks;

function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// 1. Group valid coordinates by state + district to compute medians
const distMap = {};
banks.forEach(b => {
  if (!b.district || !b.lat || !b.lng) return;
  const lat = typeof b.lat === 'number' ? b.lat : parseFloat(b.lat);
  const lng = typeof b.lng === 'number' ? b.lng : parseFloat(b.lng);
  if (isNaN(lat) || isNaN(lng)) return;
  if (Math.abs(lat - lng) < 0.001 || lat < 6.5 || lat > 37.5 || lng < 68.0 || lng > 97.5) return;
  
  const key = (b.state || '').trim().toLowerCase() + '___' + b.district.trim().toLowerCase();
  if (!distMap[key]) distMap[key] = [];
  distMap[key].push({ lat, lng });
});

const distMedian = {};
for (const k in distMap) {
  const pts = distMap[k];
  pts.sort((a,b) => a.lat - b.lat);
  const medLat = pts[Math.floor(pts.length / 2)].lat;
  pts.sort((a,b) => a.lng - b.lng);
  const medLng = pts[Math.floor(pts.length / 2)].lng;
  distMedian[k] = { lat: medLat, lng: medLng };
}

// 2. Specific verified corrections for Pune / Maharashtra blood banks
// Autus Blood Centre (House No. 11, Old Pune-Mumbai Highway, near Waghmare / Sant Tukaram Hospital, Dehu Road, Pune)
const autus = banks.find(b => b.id === 1623 || b.name.toLowerCase().includes('autus'));
if (autus) {
  autus.name = 'Autus Blood Centre';
  autus.city = 'Pune';
  autus.district = 'Pune';
  autus.state = 'Maharashtra';
  autus.lat = 18.7176;
  autus.lng = 73.7289;
  autus.contactNo = '8600005558';
  autus.isValidCoord = true;
}

// Rotary Blood Centre Daund, Pune
const rotaryDaund = banks.find(b => b.name.toLowerCase().includes('rotary') && (b.address?.toLowerCase().includes('daund') || b.contactNo === '7756873333'));
if (rotaryDaund) {
  rotaryDaund.city = 'Daund';
  rotaryDaund.district = 'Pune';
  rotaryDaund.lat = 18.4682;
  rotaryDaund.lng = 74.5815;
  rotaryDaund.isValidCoord = true;
}

// Mahatma Basaveshwar Blood Centre (Mashale Nagar / Bijapur Road, Solapur)
const basav = banks.find(b => b.id === 1643 || b.name.toLowerCase().includes('mahatma basaveshwar'));
if (basav) {
  basav.name = 'Mahatma Basaveshwar Blood Centre';
  basav.city = 'Solapur';
  basav.district = 'Solapur';
  basav.state = 'Maharashtra';
  basav.lat = 17.6358;
  basav.lng = 75.9015;
  basav.isValidCoord = true;
}

// 3. Fix corrupted city names
let fixedCities = 0;
banks.forEach(b => {
  const c = (b.city || '').trim();
  const isBad = !c || c.length < 3 || /^\d|1st|2nd|3rd|floor|near|road|opp|bypass|plot|hall/i.test(c);
  if (isBad && b.district && b.district.trim().length >= 3) {
    b.city = b.district.trim();
    fixedCities++;
  }
});
console.log('Fixed bad cities:', fixedCities);

  // 4. Verified outlier, zero-coord, and name/city cleanups
// Drop fake demo entry id 147 ("DEMOO BLOOD CENTRE PGI", Amritsar / Chandigarh, lat 0 lng 0)
const cleanedBanks = banks.filter((b) => !(b.id === 147 || /DEMOO BLOOD CENTRE/i.test(b.name || '')));
const removedDemoCount = banks.length - cleanedBanks.length;

const EXACT_FIXES = {
  234: { lat: 21.7131, lng: 81.5334 },
  409: { lat: 23.241748, lng: 69.67181 },
  417: { lat: 22.701204, lng: 72.872039 },
  422: { lat: 21.700686, lng: 72.989571 },
  441: { city: 'Vyara', lat: 21.1166, lng: 73.391 },
  489: { city: 'Vyara', lat: 21.113314, lng: 73.3948 },
  509: { lat: 22.2662, lng: 73.7115 },
  525: { lat: 21.517537, lng: 70.453799 },
  546: { lat: 23.241748, lng: 69.67181 },
  572: { lat: 22.762228, lng: 73.608892 },
  783: { city: 'Vijaypur', lat: 32.5679, lng: 75.0195 },
  893: { lat: 15.0415, lng: 76.2118 },
  1056: { name: 'Kasturba Medical College (KMC) Blood Centre, Mangalore' },
  1128: { lat: 15.2689, lng: 76.3909 },
  1305: { city: 'Kadakkal', district: 'Kollam', lat: 8.8312, lng: 76.9245 },
  1326: { city: 'Ottapalam', district: 'Palakkad', lat: 10.7745, lng: 76.3782 },
  1483: { lat: 24.98, lng: 80.52 },
  1540: { lat: 24.573745, lng: 77.73564 },
  1911: { lat: 19.102905, lng: 77.484207 },
  2005: { lat: 20.948487, lng: 86.1356 },
  2189: { lat: 31.345, lng: 76.19 },
  3027: { lat: 18.4366, lng: 79.8659 },
  3358: { lat: 27.099624, lng: 81.924824 },
  3423: { lat: 28.50511, lng: 80.118421 },
  3828: { lat: 25.7604, lng: 84.1487 },
  3862: { city: 'Ballia', lat: 25.764, lng: 84.152 },
  3883: { lat: 27.875219, lng: 78.146821 },
  4117: { name: 'Government General Hospital (GGH) Blood Centre, Vizianagaram' },
  4523: { lat: 27.5861, lng: 91.8594 },
  4533: { lat: 26.1641, lng: 90.6252 },
  4540: { lat: 26.3229, lng: 91.0066 },
  4554: { city: 'Goalpara', lat: 26.171, lng: 90.619 },
  4562: { lat: 26.326, lng: 91.012 },
  4583: { lat: 26.0398, lng: 89.9612 },
  4601: { lat: 26.2528, lng: 92.3426 },
};

let snappedCoords = 0;
let exactPatched = 0;
cleanedBanks.forEach((b) => {
  const fix = EXACT_FIXES[b.id];
  if (fix) {
    Object.assign(b, fix);
    if (fix.lat != null && fix.lng != null) b.isValidCoord = true;
    exactPatched++;
  }
  if (b.id === 1623 || b.id === 1643 || fix) return;
  if (!b.district) return;
  const key = (b.state || '').trim().toLowerCase() + '___' + b.district.trim().toLowerCase();
  const med = distMedian[key];
  if (!med) return;

  const lat = typeof b.lat === 'number' ? b.lat : parseFloat(b.lat);
  const lng = typeof b.lng === 'number' ? b.lng : parseFloat(b.lng);

  const isInvalid = !lat || !lng || isNaN(lat) || isNaN(lng) || Math.abs(lat - lng) < 0.001 || lat < 6.5 || lat > 37.5 || lng < 68.0 || lng > 97.5;
  const isFarOutlier = !isInvalid && haversine(lat, lng, med.lat, med.lng) > 80;

  if (isInvalid || isFarOutlier) {
    b.lat = Math.round(med.lat * 1000000) / 1000000;
    b.lng = Math.round(med.lng * 1000000) / 1000000;
    b.isValidCoord = true;
    snappedCoords++;
  }
});
console.log('Removed demo records:', removedDemoCount, '| Exact fixes applied:', exactPatched, '| Snapped outliers:', snappedCoords);

// Recompute exact stateStats & metadata from cleanedBanks so counts never drift
const rebuiltStats = {};
cleanedBanks.forEach((b) => {
  const st = (b.state || '').trim();
  if (!st) return;
  if (!rebuiltStats[st]) {
    rebuiltStats[st] = { totalBanks: 0, government: 0, charity: 0, private: 0, componentEnabled: 0, cities: [] };
  }
  const s = rebuiltStats[st];
  s.totalBanks++;
  const cat = (b.category || '').toLowerCase();
  if (cat === 'government') s.government++;
  else if (cat === 'charity' || cat === 'charitable') s.charity++;
  else if (cat === 'private') s.private++;
  if (b.hasComponent) s.componentEnabled++;
  if (b.city && b.city.trim()) s.cities.push(b.city.trim());
});
for (const st of Object.keys(rebuiltStats)) {
  rebuiltStats[st].cities = Array.from(new Set(rebuiltStats[st].cities)).sort((a, b) => a.localeCompare(b));
}

data.bloodBanks = cleanedBanks;
data.stateStats = rebuiltStats;
data.metadata.totalRecords = cleanedBanks.length;
data.metadata.totalStates = Object.keys(rebuiltStats).length;
data.metadata.lastUpdated = new Date().toISOString();
fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), 'utf8');
console.log('Successfully updated', jsonPath, '| totalRecords:', cleanedBanks.length);

// 5. Generate idempotent Supabase SQL migration to sync cleaned coordinates & quarantine junk rows
const sqlLines = [
  '-- Migration: Clean corrupted blood_banks coordinates, demo/placeholder rows, and truncated cities',
  '-- Generated by scripts/apply_blood_bank_geo_fix.js',
  '',
  'BEGIN;',
  '',
  '-- 1. Remove placeholder/demo rows from directory and search',
  "UPDATE public.blood_banks SET verified = false WHERE name = '-, -' OR name ILIKE '%DEMOO BLOOD CENTRE%';",
  '',
  '-- 2. Clean truncated/garbage city fragments in Maharashtra',
  "UPDATE public.blood_banks SET city = district WHERE district IS NOT NULL AND length(trim(district)) >= 3 AND (city ~ '^(Near|1st f|Basement Of)' OR length(trim(coalesce(city, ''))) < 3 OR city ILIKE 'Dr.Rajendra Gode Multispeciality%');",
  '',
  '-- 3. Apply verified coordinate & metadata repairs matching source_id',
];
const sq = (v) => "'" + String(v).replace(/'/g, "''") + "'";
cleanedBanks.forEach((b) => {
  if (!b.isValidCoord || !b.lat || !b.lng) return;
  const fix = EXACT_FIXES[b.id];
  if (fix || b.id === 1623 || b.id === 1643) {
    const sets = [`latitude = ${Number(b.lat)}`, `longitude = ${Number(b.lng)}`];
    if (fix?.city) sets.push(`city = ${sq(fix.city)}`);
    if (fix?.district) sets.push(`district = ${sq(fix.district)}`);
    if (fix?.name) sets.push(`name = ${sq(fix.name)}`);
    sqlLines.push(`UPDATE public.blood_banks SET ${sets.join(', ')} WHERE source_id = ${Number(b.id)};`);
  } else {
    // Also repair any Supabase row that currently has 0, null, or swapped lat===lng using valid blood_banks.json coords
    sqlLines.push(
      `UPDATE public.blood_banks SET latitude = ${Number(b.lat)}, longitude = ${Number(b.lng)} WHERE source_id = ${Number(b.id)} AND (latitude IS NULL OR longitude IS NULL OR (latitude = 0 AND longitude = 0) OR abs(latitude - longitude) < 0.001);`
    );
  }
});
sqlLines.push('', 'COMMIT;', '');
const migrationPath = path.join(__dirname, '../supabase/migrations/202611250001_clean_blood_banks_geo.sql');
fs.writeFileSync(migrationPath, sqlLines.join('\n'), 'utf8');
console.log('Generated SQL migration:', migrationPath);
