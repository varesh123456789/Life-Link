/**
 * Sync static frontend directory & Karishma gazetteer from live Supabase `public.blood_banks`.
 *
 * Updates:
 *   1. public/data/blood_banks.json        (preserving { metadata, stateStats, bloodBanks } shape)
 *   2. supabase/functions/karishma-gateway/lib/india_locations.ts
 *
 * Usage:
 *   node scripts/sync_directory_artifacts.mjs
 */

import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env");
const JSON_PATH = path.join(ROOT, "public", "data", "blood_banks.json");
const GAZETTEER_PATH = path.join(
  ROOT,
  "supabase",
  "functions",
  "karishma-gateway",
  "lib",
  "india_locations.ts",
);

function loadEnv() {
  return Object.fromEntries(
    fs
      .readFileSync(ENV_PATH, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => {
        const idx = line.indexOf("=");
        return idx > 0 ? [line.slice(0, idx).trim(), line.slice(idx + 1).trim()] : null;
      })
      .filter(Boolean),
  );
}

function isValidIndiaCoord(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) return false;
  if (Math.abs(lat - lng) < 0.001) return false;
  return lat >= 6.5 && lat <= 37.5 && lng >= 68.0 && lng <= 97.5;
}

async function fetchLiveBloodBanks(url, anonKey) {
  const rows = [];
  for (let from = 0; from < 20000; from += 1000) {
    const res = await fetch(
      `${url.replace(/\/$/, "")}/rest/v1/blood_banks?select=*&order=id.asc`,
      {
        headers: {
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
          Range: `${from}-${from + 999}`,
        },
      },
    );
    const chunk = await res.json();
    if (!Array.isArray(chunk)) {
      throw new Error(`Supabase fetch failed (${res.status}): ${JSON.stringify(chunk)}`);
    }
    rows.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return rows;
}

function buildGazetteerEntries(dbRows) {
  const states = new Set();
  const rawLocs = new Set();

  for (const row of dbRows) {
    if (row.state) states.add(String(row.state).trim().toLowerCase());
    for (const field of ["city", "district"]) {
      const v = String(row[field] || "")
        .trim()
        .toLowerCase()
        .replace(/[.,]+$/g, "")
        .replace(/\s+/g, " ");
      if (v) rawLocs.add(v);
    }
  }

  const EXCLUDE_EXACT = new Set([
    "east", "west", "north", "south", "central", "new", "old", "upper", "lower", "near", "nea",
    "pen", "bid", "ara", "agar", "indi", "ntr", "vzm", "raj", "test", "demo", "none", "null",
    "others", "other", "unknown", "city", "town", "rural", "urban", "main", "head", "area",
    "zone", "block", "sector", "bank", "banks", "hospital", "camp", "state", "india",
    "begun", "station", "colony", "market", "campus", "street", "village", "district",
    "general", "medical", "college", "national", "center", "centre", "branch", "unit",
    "madhya pradesh", "uttar pradesh", "tamil nadu", "west bengal", "andhra pradesh",
  ]);
  const badWordRx =
    /\b(road|street|crossing|basement|office|front|behind|opposite|hospital|college|po|bazaar|bldg|building|complex|opp|nr|beside|ground|floor|ward|distt)\b/i;

  const kept = new Set();
  for (const k of rawLocs) {
    if (k.length < 4 || k.length > 35) continue;
    if (!/^[a-z][a-z\s-]{3,}$/.test(k)) continue;
    if (EXCLUDE_EXACT.has(k) || states.has(k) || badWordRx.test(k)) continue;
    if (/^(east|west|north|south|central|new|old|upper|lower)\s+[a-z\s-]+$/.test(k)) {
      if (
        !/(garo|godavari|kameng|khasi|nimar|siang|singhbhum|tripura|sikkim|delhi|chandigarh|goa|dibang|subansiri|medinipur|midnapore|dinajpur|champaran|kashmir|karbi|andaman|lakhimpur|jaintia|parganas)/i.test(
          k,
        )
      ) {
        continue;
      }
    }
    kept.add(k);
    if (k.includes("-")) kept.add(k.replace(/\s*-\s*/g, " ").replace(/\s+/g, " ").trim());
  }

  for (const extra of [
    "leh",
    "nuh",
    "mau",
    "una",
    "diu",
    "uri",
    "wai",
    "ara",
    "mul",
    "lakshadweep",
    "pimpri-chinchwad",
    "pimpri chinchwad",
    "navi mumbai",
    "greater noida",
    "new delhi",
    "delhi",
    "abu road",
    "mira road",
    "baloda bazaar",
    "baloda bazar",
    "east jaintia hills",
    "south 24 parganas",
    "north 24 parganas",
    "24 paraganas south",
    "24 paraganas north",
    "konaseema",
    "kaimur bhabua",
    "lahul and spiti",
    "lahaul and spiti",
    "agar malwa",
    "manesar",
    "dispur",
    "robertsonpet",
  ]) {
    if (!states.has(extra) || extra === "delhi" || extra === "new delhi" || extra === "lakshadweep") {
      kept.add(extra);
    }
  }

  return [...kept].sort((a, b) => b.length - a.length || a.localeCompare(b));
}

async function main() {
  const env = loadEnv();
  const dbRows = await fetchLiveBloodBanks(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  const existingJson = fs.existsSync(JSON_PATH)
    ? JSON.parse(fs.readFileSync(JSON_PATH, "utf8"))
    : { bloodBanks: [] };

  const legacyBySourceId = new Map();
  for (const item of existingJson.bloodBanks || []) {
    if (item.id != null) legacyBySourceId.set(String(item.id), item);
  }

  const verifiedRows = dbRows.filter((r) => r.verified !== false);
  const stateMap = new Map();
  const allDistricts = new Set();
  const allCities = new Set();
  let validCoords = 0;

  const bloodBanks = verifiedRows.map((r) => {
    const legacy = legacyBySourceId.get(String(r.source_id || "")) || {};
    const validCoord = isValidIndiaCoord(r.latitude, r.longitude);
    if (validCoord) validCoords++;

    const st = (r.state || "").trim();
    const dist = (r.district || "").trim();
    const city = (r.city || "").trim();
    if (dist) allDistricts.add(dist.toLowerCase());
    if (city) allCities.add(city.toLowerCase());

    if (st) {
      if (!stateMap.has(st)) {
        stateMap.set(st, {
          name: st,
          totalBanks: 0,
          districts: new Set(),
          cities: new Set(),
          componentCount: 0,
          apheresisCount: 0,
          validCoordsCount: 0,
        });
      }
      const stEntry = stateMap.get(st);
      stEntry.totalBanks++;
      if (dist) stEntry.districts.add(dist);
      if (city) stEntry.cities.add(city);
      if (r.component_enabled) stEntry.componentCount++;
      if (legacy.hasApheresis) stEntry.apheresisCount++;
      if (validCoord) stEntry.validCoordsCount++;
    }

    return {
      ...legacy,
      id: r.source_id || r.id,
      dbId: r.id,
      name: r.name,
      state: st,
      district: dist,
      city,
      address: r.address || "",
      pincode: r.pincode || legacy.pincode || "",
      contactNo: r.phone || legacy.contactNo || "",
      email: r.email || legacy.email || "",
      category: r.category || legacy.category || "",
      facilityType: r.facility_type || legacy.facilityType || "Blood Bank",
      hasComponent: r.component_enabled ?? legacy.hasComponent ?? false,
      lat: validCoord ? r.latitude : null,
      lng: validCoord ? r.longitude : null,
      isValidCoord: validCoord,
    };
  });

  const stateStats = {};
  for (const [st, entry] of [...stateMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    stateStats[st] = {
      name: entry.name,
      totalBanks: entry.totalBanks,
      districtCount: entry.districts.size,
      districts: [...entry.districts].sort(),
      cityCount: entry.cities.size,
      cities: [...entry.cities].sort(),
      componentCount: entry.componentCount,
      apheresisCount: entry.apheresisCount,
      validCoordsCount: entry.validCoordsCount,
    };
  }

  const outJson = {
    metadata: {
      totalRecords: bloodBanks.length,
      totalStates: stateMap.size,
      totalDistricts: allDistricts.size,
      totalCities: allCities.size,
      generatedAt: existingJson.metadata?.generatedAt || new Date().toISOString(),
      validCoordinatesCount: validCoords,
      unplottableCoordinatesCount: bloodBanks.length - validCoords,
      verifiedMatches: bloodBanks.length,
      sourceDataset: "Supabase verified public.blood_banks + e-RaktKosh Directory Sync",
      lastUpdated: new Date().toISOString(),
    },
    stateStats,
    bloodBanks,
  };

  fs.writeFileSync(JSON_PATH, `${JSON.stringify(outJson, null, 2)}\n`, "utf8");

  const sortedGazetteer = buildGazetteerEntries(verifiedRows);
  const gazetteerTs = [
    "// Auto-generated from official Life-Link blood_banks dataset (cities & districts across India).",
    "// Sorted longest-first for deterministic O(n-grams) lookup without regex compilation overhead.",
    `export const INDIA_CITY_DISTRICT_GAZETTEER: readonly string[] = ${JSON.stringify(sortedGazetteer, null, 2)};`,
    "",
    "export const INDIA_LOCATION_SET: ReadonlySet<string> = new Set(INDIA_CITY_DISTRICT_GAZETTEER);",
    "",
  ].join("\n");
  fs.writeFileSync(GAZETTEER_PATH, gazetteerTs, "utf8");

  console.log("Synced directory artifacts cleanly:");
  console.log("  blood_banks.json totalRecords:", bloodBanks.length, "states:", stateMap.size);
  console.log("  india_locations.ts entries:", sortedGazetteer.length);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
