// Karishma Gateway — Live LifeLink Intelligence Tools
// Provides secure, read-only querying for:
// 1. Blood Bank Directory (blood_banks)
// 2. Live Blood Stock (blood_stock_import_staging via stock_bank_mapping)
// 3. Upcoming Blood Donation Camps (blood_camps)

import { INDIA_CITY_DISTRICT_GAZETTEER, INDIA_LOCATION_SET } from "./india_locations.ts";
export { INDIA_CITY_DISTRICT_GAZETTEER, INDIA_LOCATION_SET };

export interface ToolArgumentSchema {
  type: string;
  description: string;
  properties?: Record<string, { type: string; description: string; required?: boolean }>;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolArgumentSchema;
}

export interface ToolDispatchResult {
  tool: string;
  status: "success" | "empty" | "error" | "rejected";
  message: string;
  data: unknown | null;
  executed: boolean;
  args?: Record<string, unknown>;
  provenance_receipt?: string;
}

export interface BloodBankFilter {
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  name?: string;
  limit?: number;
}

export interface BloodStockFilter {
  city?: string;
  state?: string;
  pincode?: string;
  blood_group?: string;
  blood_groups?: string[];
  component?: string;
  limit?: number;
}

export interface BloodCampFilter {
  city?: string;
  status?: string;
  limit?: number;
}

export const ALLOWED_TOOLS: Record<string, ToolDefinition> = {
  blood_bank_search: {
    name: "blood_bank_search",
    description: "Search blood banks by city, district, state, pincode, or facility name.",
    parameters: {
      type: "object",
      description: "Search criteria for blood bank facilities.",
      properties: {
        city: { type: "string", description: "City name (e.g. Pune, Mumbai)." },
        district: { type: "string", description: "District name." },
        state: { type: "string", description: "State or UT name (e.g. Maharashtra)." },
        pincode: { type: "string", description: "6-digit postal pincode." },
        name: { type: "string", description: "Hospital or blood bank name." },
        limit: { type: "number", description: "Maximum records to return (default 10, max 25)." },
      },
    },
  },
  blood_stock_query: {
    name: "blood_stock_query",
    description: "Query live blood stock availability by location, blood group, and component.",
    parameters: {
      type: "object",
      description: "Criteria for blood stock lookup.",
      properties: {
        city: { type: "string", description: "City name (e.g. Pune)." },
        state: { type: "string", description: "State name." },
        blood_group: { type: "string", description: "Blood group (e.g. O+, A+, B+, AB+, O-, A-, B-, AB-)." },
        component: { type: "string", description: "Component type (e.g. Whole Blood, Packed Red Blood Cells, Platelets)." },
        limit: { type: "number", description: "Maximum facilities to return (default 10, max 20)." },
      },
    },
  },
  blood_camps_list: {
    name: "blood_camps_list",
    description: "List verified upcoming blood donation camps.",
    parameters: {
      type: "object",
      description: "Filter criteria for blood donation camps.",
      properties: {
        city: { type: "string", description: "City to filter donation camps." },
        status: { type: "string", description: "Camp status: upcoming, active, completed." },
        limit: { type: "number", description: "Maximum records to return (default 10, max 25)." },
      },
    },
  },
  blood_camps_info: {
    name: "blood_camps_info",
    description: "Retrieve detailed information for a specific blood donation camp.",
    parameters: {
      type: "object",
      description: "Parameters for single camp lookup.",
      properties: {
        camp_id: { type: "string", description: "Unique UUID identifier of the camp.", required: true },
      },
    },
  },
};

export const ALLOWED_TOOL_NAMES = new Set(Object.keys(ALLOWED_TOOLS));

/**
 * Normalizes blood group format (e.g., "o positive" -> "O+", "A pos" -> "A+", "O negative" -> "O-").
 */
export function cleanPhone(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^[\s,;:/|-]+|[\s,;:/|-]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length >= 6 && /\d/.test(cleaned) ? cleaned : null;
}

export const COMMON_INDIAN_CITIES = [
  "pimpri-chinchwad", "pimpri chinchwad", "pimpri", "chinchwad", "hinjewadi", "greater noida", "navi mumbai", "port blair",
  "sri ganganagar", "new delhi", "tiruchirappalli", "thiruvananthapuram",
  "pune", "mumbai", "delhi", "bangalore", "bengaluru", "chennai", "hyderabad",
  "kolkata", "calcutta", "ahmedabad", "jaipur", "surat", "lucknow", "kanpur", "nagpur",
  "indore", "thane", "bhopal", "visakhapatnam", "vizag", "patna", "vadodara", "baroda",
  "ghaziabad", "ludhiana", "agra", "nashik", "faridabad", "meerut", "rajkot", "varanasi",
  "srinagar", "aurangabad", "dhanbad", "amritsar", "allahabad", "prayagraj", "howrah",
  "ranchi", "gwalior", "jabalpur", "coimbatore", "vijayawada", "jodhpur", "madurai",
  "raipur", "kota", "chandigarh", "guwahati", "solapur", "hubli", "hubballi", "dharwad",
  "mysore", "mysuru", "gurgaon", "gurugram", "noida", "kochi", "cochin", "ernakulam",
  "dehradun", "kolhapur", "nanded", "jalgaon", "akola", "latur", "dhule", "satara",
  "sangli", "ahmednagar", "chandrapur", "amravati", "kalyan", "dombivli", "panvel",
  "vasai", "virar", "ulhasnagar", "bhiwandi", "udaipur", "ajmer", "bikaner", "sikar",
  "gandhinagar", "jamnagar", "bhavnagar", "ujjain", "bilaspur", "bhilai", "durg", "korba",
  "jamshedpur", "bokaro", "deoghar", "bhubaneswar", "cuttack", "rourkela", "sambalpur",
  "berhampur", "siliguri", "durgapur", "asansol", "warangal", "guntur", "tirupati",
  "nellore", "kakinada", "rajahmundry", "kurnool", "anantapur", "nizamabad", "karimnagar",
  "khammam", "mangalore", "mangaluru", "belgaum", "belagavi", "kalaburagi", "gulbarga",
  "shivamogga", "shimoga", "tumakuru", "tumkur", "ballari", "bellary", "vijayapura",
  "bijapur", "hosapete", "hospet", "hospete", "trichy", "salem", "tirunelveli", "vellore",
  "thoothukudi", "tuticorin", "nagercoil", "tiruppur", "erode", "thanjavur", "trivandrum",
  "kozhikode", "thrissur", "kollam", "palakkad", "kannur", "kottayam", "alappuzha",
  "malappuram", "bareilly", "aligarh", "moradabad", "gorakhpur", "mathura", "jhansi",
  "ayodhya", "faizabad", "ballia", "gonda", "pilibhit", "ashoknagar", "haridwar",
  "roorkee", "haldwani", "nainital", "jammu", "shimla", "panaji", "margao",
  "pondicherry", "puducherry", "silvassa", "daman", "diu", "itanagar", "gangtok",
  "aizawl", "kohima", "leh", "kargil", "kavaratti", "tezpur", "dimapur", "firozpur",
  "mohali", "panchkula", "rohtak", "hisar", "karnal", "panipat", "ambala", "sonipat",
  "bhiwani", "jalandhar", "patiala", "bathinda", "shillong", "imphal", "agartala",
  "secunderabad"
];

export const INDIAN_STATES_AND_UTS: Array<{
  canonical: string;
  aliases: string[];
  postal?: string[];
}> = [
  { canonical: "Andhra Pradesh", aliases: ["andhra pradesh", "andhra"], postal: ["ap"] },
  { canonical: "Arunachal Pradesh", aliases: ["arunachal pradesh", "arunachal"], postal: ["ar"] },
  { canonical: "Assam", aliases: ["assam"], postal: ["as"] },
  { canonical: "Bihar", aliases: ["bihar"], postal: ["br"] },
  { canonical: "Chhattisgarh", aliases: ["chhattisgarh", "chattisgarh", "chhatisgarh"], postal: ["cg", "ct"] },
  { canonical: "Goa", aliases: ["goa"], postal: ["ga"] },
  { canonical: "Gujarat", aliases: ["gujarat", "gujrat"], postal: ["gj"] },
  { canonical: "Haryana", aliases: ["haryana"], postal: ["hr"] },
  { canonical: "Himachal Pradesh", aliases: ["himachal pradesh", "himachal"], postal: ["hp"] },
  { canonical: "Jharkhand", aliases: ["jharkhand", "jharkand"], postal: ["jh"] },
  { canonical: "Karnataka", aliases: ["karnataka", "karnatca", "karnatka", "karnataca", "karntk"], postal: ["ka"] },
  { canonical: "Kerala", aliases: ["kerala", "kerla"], postal: ["kl"] },
  { canonical: "Madhya Pradesh", aliases: ["madhya pradesh", "madhyapradesh"], postal: ["mp"] },
  { canonical: "Maharashtra", aliases: ["maharashtra", "maharastra", "maharashtraa"], postal: ["mh"] },
  { canonical: "Manipur", aliases: ["manipur"], postal: ["mn"] },
  { canonical: "Meghalaya", aliases: ["meghalaya"], postal: ["ml"] },
  { canonical: "Mizoram", aliases: ["mizoram"], postal: ["mz"] },
  { canonical: "Nagaland", aliases: ["nagaland"], postal: ["nl"] },
  { canonical: "Odisha", aliases: ["odisha", "orissa"], postal: ["od", "or"] },
  { canonical: "Punjab", aliases: ["punjab"], postal: ["pb"] },
  { canonical: "Rajasthan", aliases: ["rajasthan", "rajastan"], postal: ["rj"] },
  { canonical: "Sikkim", aliases: ["sikkim"], postal: ["sk"] },
  { canonical: "Tamil Nadu", aliases: ["tamil nadu", "tamilnadu", "tamilnad"], postal: ["tn"] },
  { canonical: "Telangana", aliases: ["telangana", "telengana"], postal: ["ts", "tg"] },
  { canonical: "Tripura", aliases: ["tripura"], postal: ["tr"] },
  { canonical: "Uttar Pradesh", aliases: ["uttar pradesh", "uttarpradesh"], postal: ["up"] },
  { canonical: "Uttarakhand", aliases: ["uttarakhand", "uttrakhand", "uttaranchal"], postal: ["uk", "ua"] },
  { canonical: "West Bengal", aliases: ["west bengal", "westbengal", "bengal"], postal: ["wb"] },
  // Union Territories
  { canonical: "Andaman and Nicobar Islands", aliases: ["andaman and nicobar islands", "andaman and nicobar", "andaman", "nicobar"], postal: ["an"] },
  { canonical: "Chandigarh", aliases: ["chandigarh"], postal: ["ch"] },
  { canonical: "Dadra and Nagar Haveli and Daman and Diu", aliases: ["dadra and nagar haveli and daman and diu", "dadra and nagar haveli", "daman and diu", "dadra", "daman", "diu", "silvassa"], postal: ["dnh", "dd"] },
  { canonical: "Delhi", aliases: ["delhi", "new delhi", "delhi ncr", "ncr"], postal: ["dl"] },
  { canonical: "Jammu and Kashmir", aliases: ["jammu and kashmir", "jammu", "kashmir", "j&k"], postal: ["jk"] },
  { canonical: "Ladakh", aliases: ["ladakh"], postal: ["la"] },
  { canonical: "Lakshadweep", aliases: ["lakshadweep"], postal: ["ld"] },
  { canonical: "Puducherry", aliases: ["puducherry", "pondicherry"], postal: ["py"] }
];

export const COMMON_STATES = INDIAN_STATES_AND_UTS.map((s) => s.canonical.toLowerCase());

export function findFuzzyStateMatch(term?: string | null, allowPostal = false): string | null {
  if (!term || typeof term !== "string") return null;
  const clean = term.toLowerCase().trim().replace(/[^a-z0-9\s&]/g, "");
  if (!clean || clean.length < 2) return null;

  for (const entry of INDIAN_STATES_AND_UTS) {
    if (clean === entry.canonical.toLowerCase()) return entry.canonical;
    if (entry.aliases.includes(clean)) return entry.canonical;
    if (allowPostal && entry.postal?.includes(clean)) {
      return entry.canonical;
    }
  }

  // Concatenated match (e.g. 'tamilnadu' vs 'tamil nadu')
  const noSpace = clean.replace(/\s+/g, "");
  for (const entry of INDIAN_STATES_AND_UTS) {
    for (const a of entry.aliases) {
      if (noSpace === a.replace(/\s+/g, "")) return entry.canonical;
    }
  }

  // Typo fuzzy match with Levenshtein for terms >= 4 chars
  if (clean.length >= 4) {
    let best: string | null = null;
    let minD = Infinity;
    for (const entry of INDIAN_STATES_AND_UTS) {
      for (const a of entry.aliases) {
        if (a.length <= 3) continue;
        const d = levenshteinDistance(clean, a);
        const maxAllowed = a.length <= 6 ? 1 : 2;
        if (d <= maxAllowed && d < minD) {
          minD = d;
          best = entry.canonical;
        }
      }
    }
    if (best) return best;
  }
  return null;
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prevPrev = Array.from({ length: n + 1 }, (_, i) => i);
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      // Optimal string alignment: treat adjacent character transpositions (e.g. pimrpi -> pimpri) as 1 edit
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prevPrev[j - 2] + 1);
      }
      curr[j] = val;
    }
    const temp = prevPrev;
    prevPrev = prev;
    prev = curr;
    curr = temp;
  }
  return prev[n];
}

const GENERIC_LOCATION_TOKENS = new Set([
  "city", "nagar", "hills", "hill", "east", "west", "north", "south",
  "new", "old", "road", "town", "mandal", "pradesh", "island", "camp",
  "post", "steel", "metro", "rural", "urban", "cantt", "bazar", "bazaar",
  "bari", "nari", "garh", "pur", "ganj", "chouki", "shekhawati",
]);

// Common everyday English / Hinglish / medical words that must never fuzzy-rewrite to obscure towns
const NON_CITY_WORDS_FOR_FUZZY = new Set([
  "word", "work", "want", "need", "near", "here", "there", "where", "when", "what",
  "with", "from", "this", "that", "have", "will", "your", "more", "some", "than",
  "then", "them", "good", "best", "very", "just", "know", "take", "make", "find",
  "give", "help", "tell", "call", "show", "list", "city", "area", "town", "road",
  "lane", "east", "west", "north", "south", "main", "mall", "park", "hill", "lake",
  "fort", "port", "bank", "banks", "unit", "units", "care", "plus", "type", "none",
  "available", "location", "address", "details", "number", "phone", "donor", "donors",
  "patient", "patients", "female", "male", "group", "groups", "plasma", "platelet",
  "platelets", "whole", "blood", "stock", "check", "fever", "water", "daily", "today",
  "tomorrow", "great", "thanks", "thank", "hello", "sorry", "issue", "wrong", "right",
  "first", "second", "third", "state", "india", "indian", "nearby", "nearest", "closest",
  "urgent", "emergency", "donate", "donating", "register", "center", "centre", "centers",
  "centres", "hospital", "hospitals", "medical", "doctor", "clinic", "health", "service",
  "office", "police", "school", "college", "station", "market", "bazar", "bazaar", "drug",
  "drugs", "please", "could", "would", "should", "having", "about", "after", "before",
  "between", "around", "which", "whose", "these", "those", "every", "other", "share",
  "light", "night", "morning", "evening", "world", "month", "hours", "minute", "minutes",
  "positive", "negative", "packed", "cells", "frozen", "fresh", "testing", "report",
  // Hinglish blood-request words that must never fuzzy-rewrite to obscure towns
  "chahiye", "chaiye", "chahie", "milega", "milenge", "kahan", "kahaan", "kidhar",
  "batao", "bataiye", "dikhao", "dijiye", "zaroorat", "jarurat", "khun", "khoon",
  "paas", "nazdeek", "najdik", "shahar", "gaon", "jagah", "madad", "jaldi", "abhi",
  "turant", "kripya",
]);

function normalizeLocationKey(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\s*-\s*/g, "-")
    .replace(/\s+/g, " ");
}

interface GazetteerIndex {
  exactMap: Map<string, string>;
  commonSet: Set<string>;
  singleEntries: string[];
  multiEntries: Array<{ spaced: string; canonical: string; isCommon: boolean; wordCount: number }>;
  hyphenTwins: Set<string>;
}

const GAZETTEER_INDEX: GazetteerIndex = (() => {
  const exactMap = new Map<string, string>();
  const commonSet = new Set<string>();
  const singleSet = new Set<string>();
  const multiMap = new Map<string, { spaced: string; canonical: string; isCommon: boolean; wordCount: number }>();
  const hyphenTwins = new Set<string>();

  const registerEntry = (rawEntry: string, isCommon: boolean) => {
    const canonical = normalizeLocationKey(rawEntry);
    if (!canonical || canonical.length < 3) return;
    const spaced = canonical.replace(/-/g, " ");

    if (isCommon) {
      commonSet.add(canonical);
      commonSet.add(spaced);
    }

    if (!exactMap.has(canonical) || isCommon) exactMap.set(canonical, canonical);
    if (
      !exactMap.has(spaced) ||
      isCommon ||
      (!exactMap.get(spaced)!.includes("-") && canonical.includes("-"))
    ) {
      exactMap.set(spaced, canonical);
    }

    if (canonical.includes("-")) {
      hyphenTwins.add(canonical);
      for (const part of canonical.split(/[-\s]+/)) {
        if (part.length >= 5 && !GENERIC_LOCATION_TOKENS.has(part)) {
          if (!exactMap.has(part)) exactMap.set(part, part);
          singleSet.add(part);
        }
      }
    }

    if (spaced.includes(" ")) {
      const existing = multiMap.get(spaced);
      if (
        !existing ||
        (isCommon && !existing.isCommon) ||
        (isCommon === existing.isCommon && !existing.canonical.includes("-") && canonical.includes("-"))
      ) {
        multiMap.set(spaced, {
          spaced,
          canonical,
          isCommon,
          wordCount: spaced.split(" ").length,
        });
      }
    } else {
      singleSet.add(spaced);
    }
  };

  for (const c of COMMON_INDIAN_CITIES) registerEntry(c, true);
  // Skip 1-char corrupted spellings of COMMON_INDIAN_CITIES as fuzzy targets (keep exact DB alias support via CITY_SYNONYM_GROUPS)
  const commonWordSet = new Set(COMMON_INDIAN_CITIES.map((c) => normalizeLocationKey(c).replace(/-/g, " ")));
  for (const g of INDIA_CITY_DISTRICT_GAZETTEER) {
    const gNorm = normalizeLocationKey(g);
    const gSpaced = gNorm.replace(/-/g, " ");
    const isSpellingDefectOfCommon =
      gSpaced.length >= 10 &&
      !commonWordSet.has(gSpaced) &&
      Array.from(commonWordSet).some(
        (c) => c.length >= 10 && Math.abs(c.length - gSpaced.length) <= 2 && levenshteinDistance(c, gSpaced) <= 2
      );
    if (!isSpellingDefectOfCommon) {
      registerEntry(g, false);
    }
  }

  // Ensure major renamed Indian cities resolve cleanly in exact/alias lookups
  for (const alias of ["sambhajinagar", "dharashiv", "ayodhya", "narmadapuram", "prayagraj"]) {
    registerEntry(alias, true);
  }

  return {
    exactMap,
    commonSet,
    singleEntries: Array.from(singleSet),
    multiEntries: Array.from(multiMap.values()),
    hyphenTwins,
  };
})();

export function lookupExactIndianLocation(raw?: string | null): string | null {
  if (!raw) return null;
  const norm = normalizeLocationKey(raw);
  if (!norm) return null;
  return GAZETTEER_INDEX.exactMap.get(norm) || GAZETTEER_INDEX.exactMap.get(norm.replace(/-/g, " ")) || null;
}

export function findFuzzyCityMatch(word?: string | null): string | null {
  if (!word || word.length < 3) return null;
  const w = normalizeLocationKey(word);
  const wSpaced = w.replace(/-/g, " ");

  // Exact match across COMMON_INDIAN_CITIES + all 2,650+ gazetteer entries + safe hyphen constituents:
  // prevents valid towns/districts (e.g. "satna", "nagaur", "pimpri") from fuzzy-rewriting.
  const exact = GAZETTEER_INDEX.exactMap.get(w) || GAZETTEER_INDEX.exactMap.get(wSpaced);
  if (exact) {
    return exact;
  }

  if (wSpaced.length < 4 || NON_CITY_WORDS_FOR_FUZZY.has(wSpaced)) {
    return null;
  }
  if (findFuzzyStateMatch(wSpaced)) {
    return null;
  }

  let bestMatch: string | null = null;
  let minDistance = Infinity;
  let bestIsCommon = false;
  let bestSameFirst = false;

  const isBetterCandidate = (dist: number, isCommon: boolean, sameFirst: boolean) => {
    if (dist !== minDistance) return dist < minDistance;
    if (sameFirst !== bestSameFirst) return sameFirst;
    if (isCommon !== bestIsCommon) return isCommon;
    return false;
  };

  // Multi-word / twin-city fuzzy matching across all 330+ multi-word Indian cities & districts
  if (wSpaced.includes(" ")) {
    const wWords = wSpaced.split(" ").filter(Boolean);
    for (const entry of GAZETTEER_INDEX.multiEntries) {
      if (Math.abs(wWords.length - entry.wordCount) > 1) continue;
      if (Math.abs(wSpaced.length - entry.spaced.length) > 2) continue;

      const dist = levenshteinDistance(wSpaced, entry.spaced);
      const maxAllowed = entry.spaced.length <= 10 ? 1 : 2;
      const sameFirst = wSpaced[0] === entry.spaced[0];

      if (dist <= maxAllowed && (dist === 1 || sameFirst)) {
        if (isBetterCandidate(dist, entry.isCommon, sameFirst)) {
          minDistance = dist;
          bestMatch = entry.canonical;
          bestIsCommon = entry.isCommon;
          bestSameFirst = sameFirst;
        }
      }
    }
    return bestMatch;
  }

  // Single-word prefix / typo matching across COMMON_INDIAN_CITIES + full national gazetteer
  for (const city of GAZETTEER_INDEX.singleEntries) {
    const isCommon = GAZETTEER_INDEX.commonSet.has(city);

    // Restrict <= 4-char town fuzzy matching strictly to major COMMON_INDIAN_CITIES with same first letter
    if (city.length <= 4) {
      if (!isCommon || wSpaced.length < 4 || wSpaced[0] !== city[0]) continue;
    } else if (!isCommon && wSpaced.length < 5) {
      continue;
    }

    if (Math.abs(wSpaced.length - city.length) > 2) continue;

    if (isCommon && city.length >= 5 && wSpaced.startsWith(city) && wSpaced.length - city.length <= 2) {
      return city;
    }
    if (isCommon && wSpaced.length >= 5 && city.startsWith(wSpaced) && city.length - wSpaced.length <= 2) {
      return city;
    }

    const dist = levenshteinDistance(wSpaced, city);
    const maxAllowed = !isCommon ? 1 : (city.length <= 4 ? 1 : (city.length <= 6 ? 1 : 2));
    const sameFirst = wSpaced[0] === city[0];

    // Obscure gazetteer towns allow at most 1 edit with matching first letter (or length >= 6 swap)
    const passesAnchor = isCommon ? (dist === 1 || sameFirst) : (sameFirst || (city.length >= 6 && dist === 1));
    if (dist <= maxAllowed && passesAnchor && isBetterCandidate(dist, isCommon, sameFirst)) {
      minDistance = dist;
      bestMatch = city;
      bestIsCommon = isCommon;
      bestSameFirst = sameFirst;
    }
  }

  return bestMatch;
}

const CITY_SYNONYM_GROUPS: Array<{ keys: string[]; clauses: string[] }> = [
  { keys: ["bangalore", "bengaluru"], clauses: ["city.ilike.%bangalore%", "city.ilike.%bengaluru%", "district.ilike.%bengaluru%"] },
  { keys: ["gurgaon", "gurugram"], clauses: ["city.ilike.%gurgaon%", "city.ilike.%gurugram%", "district.ilike.%gurugram%"] },
  { keys: ["allahabad", "prayagraj"], clauses: ["city.ilike.%allahabad%", "city.ilike.%prayagraj%", "district.ilike.%prayagraj%"] },
  { keys: ["aurangabad", "sambhajinagar", "chhatrapati sambhajinagar"], clauses: ["city.ilike.%aurangabad%", "city.ilike.%sambhajinagar%", "district.ilike.%aurangabad%", "district.ilike.%sambhajinagar%"] },
  { keys: ["osmanabad", "dharashiv"], clauses: ["city.ilike.%osmanabad%", "city.ilike.%dharashiv%", "district.ilike.%osmanabad%", "district.ilike.%dharashiv%"] },
  { keys: ["faizabad", "ayodhya"], clauses: ["city.ilike.%faizabad%", "city.ilike.%ayodhya%", "district.ilike.%faizabad%", "district.ilike.%ayodhya%"] },
  { keys: ["hoshangabad", "narmadapuram"], clauses: ["city.ilike.%hoshangabad%", "city.ilike.%narmadapuram%", "district.ilike.%hoshangabad%", "district.ilike.%narmadapuram%"] },
  { keys: ["kolkata", "calcutta"], clauses: ["city.ilike.%kolkata%", "city.ilike.%calcutta%"] },
  { keys: ["chennai", "madras"], clauses: ["city.ilike.%chennai%", "city.ilike.%madras%"] },
  { keys: ["vadodara", "baroda"], clauses: ["city.ilike.%vadodara%", "city.ilike.%baroda%"] },
  { keys: ["kochi", "cochin", "ernakulam"], clauses: ["city.ilike.%kochi%", "city.ilike.%cochin%", "city.ilike.%ernakulam%", "district.ilike.%ernakulam%"] },
  { keys: ["thiruvananthapuram", "thiruvananthpuram", "thiruvanathapuram", "trivandrum"], clauses: ["city.ilike.%thiruvananthapuram%", "city.ilike.%thiruvananthpuram%", "city.ilike.%trivandrum%", "district.ilike.%thiruvananthapuram%"] },
  { keys: ["hubli", "hubballi"], clauses: ["city.ilike.%hubli%", "city.ilike.%hubballi%"] },
  { keys: ["belgaum", "belagavi"], clauses: ["city.ilike.%belgaum%", "city.ilike.%belagavi%", "district.ilike.%belagavi%"] },
  { keys: ["mysore", "mysuru"], clauses: ["city.ilike.%mysore%", "city.ilike.%mysuru%", "district.ilike.%mysuru%"] },
  { keys: ["mangalore", "mangaluru"], clauses: ["city.ilike.%mangalore%", "city.ilike.%mangaluru%"] },
  { keys: ["gulbarga", "kalaburagi"], clauses: ["city.ilike.%gulbarga%", "city.ilike.%kalaburagi%", "district.ilike.%kalaburagi%"] },
  { keys: ["bijapur", "vijayapura"], clauses: ["city.ilike.%bijapur%", "city.ilike.%vijayapura%", "district.ilike.%vijayapura%"] },
  { keys: ["bellary", "ballari"], clauses: ["city.ilike.%bellary%", "city.ilike.%ballari%", "district.ilike.%ballari%"] },
  { keys: ["shimoga", "shivamogga"], clauses: ["city.ilike.%shimoga%", "city.ilike.%shivamogga%", "district.ilike.%shivamogga%"] },
  { keys: ["tumkur", "tumakuru"], clauses: ["city.ilike.%tumkur%", "city.ilike.%tumakuru%", "district.ilike.%tumakuru%"] },
  { keys: ["hospet", "hosapete", "hospete"], clauses: ["city.ilike.%hospet%", "city.ilike.%hosapete%", "city.ilike.%hospete%"] },
  { keys: ["pondicherry", "puducherry"], clauses: ["city.ilike.%pondicherry%", "city.ilike.%puducherry%"] },
  { keys: ["visakhapatnam", "vizag"], clauses: ["city.ilike.%visakhapatnam%", "city.ilike.%vizag%", "district.ilike.%visakhapatnam%"] },
  { keys: ["trichy", "tiruchirappalli"], clauses: ["city.ilike.%trichy%", "city.ilike.%tiruchirappalli%", "district.ilike.%tiruchirappalli%"] },
  { keys: ["tuticorin", "thoothukudi"], clauses: ["city.ilike.%tuticorin%", "city.ilike.%thoothukudi%", "district.ilike.%thoothukudi%"] },
  { keys: ["beed", "bid"], clauses: ["city.ilike.%beed%", "district.ilike.%beed%", "district.ilike.%bid%"] },
  { keys: ["mohali", "sahibzada ajit singh nagar"], clauses: ["city.ilike.%mohali%", "district.ilike.%mohali%", "district.ilike.%sahibzada ajit singh nagar%"] },
  { keys: ["konaseema"], clauses: ["city.ilike.%konaseema%", "district.ilike.%konaseema%"] },
  {
    keys: ["south twenty four parganas", "south 24 parganas", "24 paraganas south"],
    clauses: ["district.ilike.%south twenty four parganas%", "district.ilike.%24 paraganas south%", "city.ilike.%south 24 parganas%"],
  },
  {
    keys: ["north twenty four parganas", "north 24 parganas", "24 paraganas north"],
    clauses: ["district.ilike.%north twenty four parganas%", "district.ilike.%24 paraganas north%", "city.ilike.%north 24 parganas%"],
  },
];

function sanitizeIndiaCoordPair(latRaw: any, lngRaw: any): { latitude: number | null; longitude: number | null } {
  const lat = typeof latRaw === "number" ? latRaw : parseFloat(latRaw);
  const lng = typeof lngRaw === "number" ? lngRaw : parseFloat(lngRaw);
  if (isNaN(lat) || isNaN(lng) || (lat === 0 && lng === 0) || Math.abs(lat - lng) < 0.01) {
    return { latitude: null, longitude: null };
  }
  if (lat < 6.5 || lat > 37.5 || lng < 68.0 || lng > 97.5) {
    return { latitude: null, longitude: null };
  }
  return { latitude: lat, longitude: lng };
}

function applyCityFilter(q: any, city: string, includeAddressFallback = false): any {
  let cTerm = city.trim();
  const cNorm = normalizeLocationKey(cTerm);
  const cSpaced = cNorm.replace(/-/g, " ");

  const synGroup = CITY_SYNONYM_GROUPS.find((g) => g.keys.includes(cSpaced) || g.keys.includes(cNorm));
  if (synGroup) {
    return q.or(
      includeAddressFallback
        ? [...synGroup.clauses, ...synGroup.keys.map((k) => `address.ilike.%${k}%`)].join(",")
        : synGroup.clauses.join(",")
    );
  }

  // Layer 2: Typo-tolerant fuzzy city auto-correction
  const fuzzy = findFuzzyCityMatch(cNorm);
  if (fuzzy && fuzzy !== cNorm && fuzzy !== cSpaced) {
    const fuzzySpaced = fuzzy.replace(/-/g, " ");
    const fuzzySyn = CITY_SYNONYM_GROUPS.find((g) => g.keys.includes(fuzzy) || g.keys.includes(fuzzySpaced));
    if (fuzzySyn) {
      return q.or(
        includeAddressFallback
          ? [...fuzzySyn.clauses, ...fuzzySyn.keys.map((k) => `address.ilike.%${k}%`)].join(",")
          : fuzzySyn.clauses.join(",")
      );
    }
    cTerm = fuzzy
      .split(/([\s-])/)
      .map((part) => (part === " " || part === "-" || !part ? part : part.charAt(0).toUpperCase() + part.slice(1)))
      .join("");
  } else if (fuzzy && (GAZETTEER_INDEX.hyphenTwins.has(fuzzy) || GAZETTEER_INDEX.hyphenTwins.has(fuzzy.replace(/\s+/g, "-")))) {
    cTerm = fuzzy
      .split(/([\s-])/)
      .map((part) => (part === " " || part === "-" || !part ? part : part.charAt(0).toUpperCase() + part.slice(1)))
      .join("");
  }

  if (cTerm.length <= 4) {
    // Short town/city tokens (e.g. "Una", "Agar", "Ara", "Mau", "Diu", "Puri") must match on
    // city/district word boundaries so "%una%" never hits "Guna" or "%agar%" hits "Gandhinagar".
    const shortClauses = [
      `city.ilike.${cTerm}`,
      `city.ilike.${cTerm} %`,
      `city.ilike.% ${cTerm}`,
      `city.ilike.% ${cTerm} %`,
      `district.ilike.${cTerm}`,
      `district.ilike.${cTerm} %`,
      `district.ilike.% ${cTerm}`,
    ];
    if (includeAddressFallback) {
      shortClauses.push(
        `address.ilike.% ${cTerm} %`,
        `address.ilike.% ${cTerm}`,
        `name.ilike.% ${cTerm} %`,
      );
    }
    return q.or(shortClauses.join(","));
  }

  // Build normalized phrase variants (supports "Pimpri-Chinchwad", "Pimpri Chinchwad", "Janjgir - Champa")
  const normTerm = normalizeLocationKey(cTerm);
  const spaceTerm = normTerm.replace(/-/g, " ");
  const phraseVariants = Array.from(
    new Set([
      cTerm,
      normTerm,
      spaceTerm,
      ...(normTerm.includes("-") ? [normTerm.replace(/-/g, " - ")] : []),
    ].filter(Boolean))
  );

  const clauses: string[] = [];
  for (const variant of phraseVariants) {
    clauses.push(`city.ilike.%${variant}%`, `district.ilike.%${variant}%`);
    if (includeAddressFallback) {
      clauses.push(`address.ilike.%${variant}%`, `name.ilike.%${variant}%`);
    }
  }

  // Hyphenated twin-cities (e.g. "Pimpri-Chinchwad", "Saraikela-Kharsawan", "Janjgir-Champa", "Didwana-Kuchaman"):
  // match individual constituent town names safely (word-boundary safe on <= 6-char tokens like "Champa")
  const isTwinCity =
    GAZETTEER_INDEX.hyphenTwins.has(normTerm) ||
    GAZETTEER_INDEX.hyphenTwins.has(normTerm.replace(/\s+/g, "-")) ||
    normTerm.includes("-");
  if (isTwinCity) {
    const constituents = normTerm
      .split(/[-\s]+/)
      .filter((part) => part.length >= 5 && !GENERIC_LOCATION_TOKENS.has(part));
    for (const part of constituents) {
      if (part.length <= 6) {
        clauses.push(
          `city.ilike.${part}`,
          `city.ilike.${part} %`,
          `city.ilike.% ${part}`,
          `city.ilike.%-${part}%`,
          `city.ilike.${part}-%`,
          `district.ilike.${part}`,
          `district.ilike.${part} %`,
          `district.ilike.% ${part}`,
          `district.ilike.%-${part}%`,
          `district.ilike.${part}-%`,
        );
        if (includeAddressFallback) {
          clauses.push(`address.ilike.% ${part}%`, `name.ilike.% ${part}%`);
        }
      } else {
        clauses.push(`city.ilike.%${part}%`, `district.ilike.%${part}%`);
        if (includeAddressFallback) {
          clauses.push(`address.ilike.%${part}%`, `name.ilike.%${part}%`);
        }
      }
    }
  }

  return q.or(Array.from(new Set(clauses)).join(","));
}

export function extractBloodGroups(raw?: string): string[] {
  if (!raw) return [];
  let s = raw
    .trim()
    .toUpperCase()
    .replace(/[-−]\s*(POS(?:ITIVE)?|NEG(?:ATIVE)?)\b/gi, " $1");

  const found: Array<{ index: number; group: string }> = [];

  const extractForToken = (
    label: string,
    tokenPattern: string,
    strictSpaceMinus: boolean,
  ) => {
    const plusRx = new RegExp(
      `(^|[^A-Z0-9])(${tokenPattern}(?:\\s*\\+(?:\\s*VE\\b)?|\\s+POS(?:ITIVE)?\\b))(?=$|[^A-Z0-9+])`,
      "gi"
    );
    const minusRx = strictSpaceMinus
      ? new RegExp(
          `(^|[^A-Z0-9])(${tokenPattern}(?:-(?:\\s*VE\\b)?|\\s+[-−](?=$|\\s*[.,;:!?)]|\\s*(?:VE|BLOOD|GROUP|TYPE|UNIT|UNITS|STOCK|NEEDED|REQUIRED|AVAILABLE|DONOR|PLASMA|PRBC|PLATELETS|IN|FOR|AT|NEAR|ONLY)\\b)|\\s+NEG(?:ATIVE)?\\b))(?=$|[^A-Z0-9-])`,
          "gi"
        )
      : new RegExp(
          `(^|[^A-Z0-9])(${tokenPattern}(?:\\s*[-−](?:\\s*VE\\b)?|\\s+NEG(?:ATIVE)?\\b))(?=$|[^A-Z0-9-])`,
          "gi"
        );

    for (const [sign, rx] of [["+", plusRx], ["-", minusRx]] as const) {
      s = s.replace(rx, (full, prefix, tokenPart, offset) => {
        found.push({ index: offset + prefix.length, group: `${label}${sign}` });
        return prefix + " ".repeat(tokenPart.length);
      });
    }
  };

  // Extract compound tokens (Oh, AB) first and mask them so A/B/O never double-match them
  extractForToken("Oh", "(?:OH|O\\(H\\)|BOMBAY)", true);
  extractForToken("AB", "AB", false);
  extractForToken("A", "A", true);
  extractForToken("B", "B", true);
  extractForToken("O", "O", true);

  if (found.length > 0) {
    found.sort((a, b) => a.index - b.index);
    return Array.from(new Set(found.map((f) => f.group)));
  }

  const standard = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "OH+", "OH-"];
  const stripped = s.replace(/\s+/g, "");
  if (standard.includes(stripped)) {
    return [stripped.startsWith("OH") ? `Oh${stripped.slice(2)}` : stripped];
  }
  return [];
}

export function normalizeBloodGroup(raw?: string): string | null {
  const groups = extractBloodGroups(raw);
  return groups.length > 0 ? groups[0] : null;
}

/**
 * Creates or retrieves a Supabase client for read-only gateway queries.
 */
async function getSupabaseClient(customClient?: any) {
  if (customClient) return customClient;
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL");
  const supabaseKey =
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
    Deno.env.get("SUPABASE_ANON_KEY") ||
    Deno.env.get("VITE_SUPABASE_ANON_KEY");

  if (!supabaseUrl || !supabaseKey) return null;
  try {
    const { createClient } = await import("jsr:@supabase/supabase-js@2");
    return createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false },
    });
  } catch (err) {
    console.error("[TOOLS] Failed to create Supabase client:", err);
    return null;
  }
}

/**
 * Resolves address/name fallback rows when city/district lookup yields 0 rows or <= 3
 * sparse rows (satellite towns and sub-cities often have 1-3 direct city rows plus extra
 * rows filed under a parent metro with the locality in address/name).
 */
async function resolveCityFallbackRows(
  primaryRows: any[] | null,
  primaryCount: number | null,
  primaryError: any,
  hasCityFilter: boolean,
  runFallback: () => Promise<{ data: any[] | null; count: number | null; error: any }>
): Promise<{ data: any[] | null; count: number | null; error: any }> {
  if (primaryError || !hasCityFilter) {
    return { data: primaryRows, count: primaryCount, error: primaryError };
  }
  if (!primaryRows || primaryRows.length === 0) {
    return await runFallback();
  }
  if (primaryRows.length <= 3) {
    const fb = await runFallback();
    if (!fb.error && fb.data && fb.data.length > primaryRows.length) {
      const primaryStates = new Set(
        primaryRows.map((b: any) => (b.state || "").trim().toLowerCase()).filter(Boolean)
      );
      const seenIds = new Set(primaryRows.map((b: any) => b.id));
      const merged = [...primaryRows];
      for (const candidate of fb.data) {
        if (seenIds.has(candidate.id)) continue;
        const cState = (candidate.state || "").trim().toLowerCase();
        if (primaryStates.size === 0 || primaryStates.has(cState)) {
          seenIds.add(candidate.id);
          merged.push(candidate);
        }
      }
      return {
        data: merged,
        count: Math.max(primaryCount || 0, merged.length),
        error: null,
      };
    }
  }
  return { data: primaryRows, count: primaryCount, error: primaryError };
}

function canonicalizeDisplayCity(raw?: string | null): string | undefined {
  if (!raw || !raw.trim()) return undefined;
  const trimmed = raw.trim();
  const fuzzy = findFuzzyCityMatch(trimmed);
  const chosen = fuzzy || trimmed;
  return chosen
    .split(/([\s-])/)
    .map((part) => (part === " " || part === "-" || !part ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join("");
}

/**
 * 1. Blood Bank Directory Query
 * Safe, read-only queries with strict limits on the actual `blood_banks` table.
 */
export async function queryBloodBanks(
  filter: BloodBankFilter,
  customClient?: any
): Promise<{ count: number; totalMatching: number; banks: any[]; error?: string }> {
  const supabase = await getSupabaseClient(customClient);
  if (!supabase) {
    return { count: 0, totalMatching: 0, banks: [], error: "Database client unavailable" };
  }

  const limit = Math.min(Math.max(filter.limit || 10, 1), 25);

  // Guard: Never perform unbounded national scan without any location or name criteria
  if (!filter.pincode && !filter.city && !filter.district && !filter.state && !filter.name) {
    return {
      count: 0,
      totalMatching: 0,
      banks: [],
      error: "Location required. Please specify a city, state, or pincode to locate blood banks.",
    };
  }

  try {
    let q = supabase
      .from("blood_banks")
      .select(
        "id, source_id, name, address, city, district, state, pincode, phone, component_enabled, verified, facility_type, category, latitude, longitude",
        { count: "exact" }
      )
      .not("name", "ilike", "-%")
      .not("name", "is", null);

    if (filter.pincode) {
      q = q.eq("pincode", filter.pincode.trim());
    } else {
      if (filter.city) {
        q = applyCityFilter(q, filter.city, false);
      }
      if (filter.district) {
        q = q.ilike("district", `%${filter.district.trim()}%`);
      }
      if (filter.state) {
        const canonState = findFuzzyStateMatch(filter.state) || filter.state;
        q = q.ilike("state", `%${canonState.trim()}%`);
      }
      if (filter.name) {
        q = q.ilike("name", `%${filter.name.trim()}%`);
      }
    }

    q = q.order("name", { ascending: true }).limit(limit);

    let { data, count, error } = await q;

    ({ data, count, error } = await resolveCityFallbackRows(
      data,
      count,
      error,
      Boolean(filter.city && !filter.pincode),
      async () => {
        let fq = supabase
          .from("blood_banks")
          .select(
            "id, source_id, name, address, city, district, state, pincode, phone, component_enabled, verified, facility_type, category, latitude, longitude",
            { count: "exact" }
          )
          .not("name", "ilike", "-%")
          .not("name", "is", null);
        fq = applyCityFilter(fq, filter.city!, true);
        if (filter.state) {
          const canonState = findFuzzyStateMatch(filter.state) || filter.state;
          fq = fq.ilike("state", `%${canonState.trim()}%`);
        }
        return await fq.order("name", { ascending: true }).limit(limit);
      }
    ));

    if (error) {
      console.error("[TOOLS:queryBloodBanks] Database error:", error.message);
      return { count: 0, totalMatching: 0, banks: [], error: error.message };
    }

    const sanitizedBanks = (data || [])
      .filter((b: any) => b.name && /[a-zA-Z]/.test(b.name) && b.name.replace(/[^a-zA-Z]/g, "").length >= 3)
      .map((b: any) => {
        const coords = sanitizeIndiaCoordPair(b.latitude, b.longitude);
        return {
          ...b,
          latitude: coords.latitude,
          longitude: coords.longitude,
          phone: cleanPhone(b.phone),
        };
      });

    return {
      count: sanitizedBanks.length,
      totalMatching: count || sanitizedBanks.length,
      banks: sanitizedBanks,
    };
  } catch (err: any) {
    console.error("[TOOLS:queryBloodBanks] Exception:", err.message);
    return { count: 0, totalMatching: 0, banks: [], error: err.message };
  }
}

/**
 * 2. Live Blood Stock Query
 * Connects `blood_banks` -> `stock_bank_mapping` -> `blood_stock_import_staging`
 * Applies chunking (batches of 3-4) to prevent statement timeouts on the 358k staging table.
 * Clearly distinguishes zero stock from unmapped/unreported stock.
 */
export async function queryBloodStock(
  filter: BloodStockFilter,
  customClient?: any
): Promise<{
  totalFacilitiesFound: number;
  totalFacilitiesInLocation?: number;
  checkedFacilitiesCount?: number;
  displayedFacilitiesCount?: number;
  mappedFacilitiesCount: number;
  unmappedFacilitiesCount: number;
  totalUnitsAvailable: number;
  displayedUnitsAvailable?: number;
  componentTotals?: Record<string, number>;
  bloodGroups?: string[];
  bloodGroupTotals?: Record<string, number>;
  bloodGroup: string | null;
  component: string | null;
  location: string;
  facilityStock: Array<{
    bankId: string;
    bankName: string;
    city: string;
    phone: string | null;
    status: "stock_reported" | "zero_stock" | "unmapped_or_unreported";
    stockUnits: number;
    byComponent?: Record<string, number>;
    byBloodGroup?: Record<string, { total: number; byComponent: Record<string, number> }>;
    component: string | null;
    lastUpdated?: string;
  }>;
  disclaimer: string;
  error?: string;
}> {
  const disclaimer =
    "Directory blood stock is synchronized daily at 03:30 AM IST from official records. Physical inventory fluctuates rapidly and real-time availability is not guaranteed; always contact the facility directly to confirm available units before traveling.";

  const supabase = await getSupabaseClient(customClient);
  if (!supabase) {
    return {
      totalFacilitiesFound: 0,
      mappedFacilitiesCount: 0,
      unmappedFacilitiesCount: 0,
      totalUnitsAvailable: 0,
      bloodGroup: filter.blood_group || null,
      component: filter.component || null,
      location: filter.pincode ? `Pincode ${filter.pincode}` : filter.city || filter.state || "All",
      facilityStock: [],
      disclaimer,
      error: "Database client unavailable",
    };
  }

  if (filter.state) {
    const canonState = findFuzzyStateMatch(filter.state) || filter.state;
    filter.state = canonState;
  }

  const canonicalGroups = Array.from(
    new Set([
      ...(Array.isArray(filter.blood_groups) ? filter.blood_groups.map((g) => normalizeBloodGroup(g)).filter(Boolean) as string[] : []),
      ...(filter.blood_group ? extractBloodGroups(filter.blood_group) : []),
    ])
  );
  const canonicalGroup = canonicalGroups.length > 0 ? canonicalGroups.join(", ") : null;
  const resolvedCity = canonicalizeDisplayCity(filter.city);
  const locationLabel = filter.pincode
    ? `Pincode ${filter.pincode.trim()}`
    : resolvedCity || filter.state || "All facilities";
  const limit = Math.min(Math.max(filter.limit || 10, 1), 20);
  const isStateScan = Boolean(filter.state && !resolvedCity && !filter.pincode);
  const scanLimit = isStateScan ? 1000 : 250;

  try {
    // Step 1: Find all blood bank facilities matching location (up to 1,000 for state scans so facilities beyond A-Z first 60 are checked)
    const buildBankQuery = (withAddressFallback: boolean) => {
      let bq = supabase
        .from("blood_banks")
        .select("id, name, address, city, state, phone, pincode, latitude, longitude", { count: "exact" })
        .not("name", "ilike", "-%")
        .not("name", "is", null);

      if (filter.pincode) {
        bq = bq.eq("pincode", filter.pincode.trim());
      } else if (resolvedCity) {
        bq = applyCityFilter(bq, resolvedCity, withAddressFallback);
      } else if (filter.state) {
        bq = bq.ilike("state", `%${filter.state.trim()}%`);
      }

      return bq.order("name", { ascending: true }).range(0, scanLimit - 1);
    };

    const initialRes = await buildBankQuery(false);
    const resolved = await resolveCityFallbackRows(
      initialRes.data,
      initialRes.count,
      initialRes.error,
      Boolean(resolvedCity && !filter.pincode),
      () => buildBankQuery(true)
    );
    const banks = resolved.data;
    const totalMatchingFacilities = resolved.count;
    const bError = resolved.error;

    const totalInLoc =
      totalMatchingFacilities !== null && totalMatchingFacilities !== undefined
        ? totalMatchingFacilities
        : banks
        ? banks.length
        : 0;

    if (bError || !banks || banks.length === 0) {
      return {
        totalFacilitiesFound: totalInLoc,
        totalFacilitiesInLocation: totalInLoc,
        checkedFacilitiesCount: 0,
        displayedFacilitiesCount: 0,
        mappedFacilitiesCount: 0,
        unmappedFacilitiesCount: 0,
        totalUnitsAvailable: 0,
        bloodGroup: canonicalGroup,
        component: filter.component || null,
        location: locationLabel,
        facilityStock: [],
        disclaimer,
        error: bError?.message,
      };
    }

    const bankIds = (banks as any[]).map((b: any) => b.id);

    // Step 2: Fetch mapping to staging source_bank_id in safe URL-sized batches
    const bankIdToSourceId = new Map<string, string>();
    const sourceIdToBankId = new Map<string, string>();
    const mapBatchSize = 250;
    const mapPromises = [];
    for (let i = 0; i < bankIds.length; i += mapBatchSize) {
      mapPromises.push(
        supabase
          .from("stock_bank_mapping")
          .select("source_bank_id, blood_bank_id")
          .in("blood_bank_id", bankIds.slice(i, i + mapBatchSize))
      );
    }
    const mapResults = await Promise.allSettled(mapPromises);
    for (const res of mapResults) {
      if (res.status === "fulfilled" && !(res.value as any)?.error && Array.isArray((res.value as any)?.data)) {
        for (const m of (res.value as any).data) {
          if (m.source_bank_id && m.blood_bank_id) {
            bankIdToSourceId.set(m.blood_bank_id, m.source_bank_id);
            sourceIdToBankId.set(m.source_bank_id, m.blood_bank_id);
          }
        }
      }
    }

    const sourceIds = Array.from(bankIdToSourceId.values());

    // Step 3: Query staging table in safe parallel chunks (filter > 0 in DB for speed & bounded payload)
    const stockRows: any[] = [];
    if (sourceIds.length > 0) {
      const chunkSize = 80;
      const chunkPromises = [];
      for (let i = 0; i < sourceIds.length; i += chunkSize) {
        const chunk = sourceIds.slice(i, i + chunkSize);
        let sq = supabase
          .from("blood_stock_import_staging")
          .select("bank_id, component, blood_group_canonical, stock_count, last_updated")
          .in("bank_id", chunk)
          .gt("stock_count", 0);

        if (canonicalGroups.length === 1) {
          sq = sq.eq("blood_group_canonical", canonicalGroups[0]);
        } else if (canonicalGroups.length > 1) {
          sq = sq.in("blood_group_canonical", canonicalGroups);
        }
        if (filter.component) {
          const cTrim = filter.component.trim().toLowerCase();
          if (cTrim === "platelets") {
            sq = sq.in("component", ["Single Donor Platelets", "Random Donor Platelets", "Platelet Concentrate"]);
          } else if (cTrim === "fresh frozen plasma" || cTrim === "plasma") {
            sq = sq.in("component", ["Fresh Frozen Plasma", "Plasma"]);
          } else {
            sq = sq.ilike("component", `%${filter.component.trim()}%`);
          }
        }
        chunkPromises.push(sq);
      }

      const chunkResults = await Promise.allSettled(chunkPromises);
      for (const res of chunkResults) {
        if (res.status === "fulfilled" && (res.value as any)?.data) {
          stockRows.push(...(res.value as any).data);
        }
      }
    }

    // Step 4: Aggregate results per facility with component & per-blood-group tracking
    const facilityStockMap = new Map<
      string,
      {
        bankId: string;
        bankName: string;
        city: string;
        address?: string;
        latitude?: number | null;
        longitude?: number | null;
        phone: string | null;
        status: "stock_reported" | "zero_stock" | "unmapped_or_unreported";
        stockUnits: number;
        byComponent: Record<string, number>;
        byBloodGroup: Record<string, { total: number; byComponent: Record<string, number> }>;
        component: string | null;
        lastUpdated?: string;
      }
    >();

    // Initialize all facilities with validated India coordinates
    for (const b of banks) {
      const sourceId = bankIdToSourceId.get(b.id);
      const coords = sanitizeIndiaCoordPair(b.latitude, b.longitude);
      facilityStockMap.set(b.id, {
        bankId: b.id,
        bankName: b.name,
        city: b.city,
        address: b.address || "",
        latitude: coords.latitude,
        longitude: coords.longitude,
        phone: cleanPhone(b.phone),
        status: sourceId ? "zero_stock" : "unmapped_or_unreported",
        stockUnits: 0,
        byComponent: {},
        byBloodGroup: {},
        component: filter.component || null,
      });
    }

    let totalUnitsAvailable = 0;
    const componentTotals: Record<string, number> = {};
    const bloodGroupTotals: Record<string, number> = {};
    for (const grp of canonicalGroups) {
      bloodGroupTotals[grp] = 0;
    }
    let mappedCount = 0;
    let unmappedCount = 0;

    for (const b of banks) {
      if (bankIdToSourceId.has(b.id)) {
        mappedCount++;
      } else {
        unmappedCount++;
      }
    }

    // Populate actual stock counts without double-counting components or merging blood groups
    for (const row of stockRows) {
      const bankId = sourceIdToBankId.get(row.bank_id);
      if (bankId && facilityStockMap.has(bankId)) {
        const item = facilityStockMap.get(bankId)!;
        const count = typeof row.stock_count === "number" ? row.stock_count : parseInt(row.stock_count, 10) || 0;
        const compName = (row.component || "Whole Blood").trim();
        const rowGroup = (row.blood_group_canonical || "").trim();

        if (count > 0) {
          item.byComponent[compName] = (item.byComponent[compName] || 0) + count;
          item.stockUnits += count;
          if (rowGroup) {
            if (!item.byBloodGroup[rowGroup]) {
              item.byBloodGroup[rowGroup] = { total: 0, byComponent: {} };
            }
            item.byBloodGroup[rowGroup].total += count;
            item.byBloodGroup[rowGroup].byComponent[compName] =
              (item.byBloodGroup[rowGroup].byComponent[compName] || 0) + count;
            bloodGroupTotals[rowGroup] = (bloodGroupTotals[rowGroup] || 0) + count;
          }
          item.status = "stock_reported";
          if (row.component) item.component = row.component;
          if (row.last_updated) {
            if (!item.lastUpdated || new Date(row.last_updated) > new Date(item.lastUpdated)) {
              item.lastUpdated = row.last_updated;
            }
          }
          totalUnitsAvailable += count;
          componentTotals[compName] = (componentTotals[compName] || 0) + count;
        }
      }
    }

    // Sort all checked facilities by highest available stock first, then mapped status, then name
    const allSorted = Array.from(facilityStockMap.values()).sort((a, b) => {
      if (b.stockUnits !== a.stockUnits) return b.stockUnits - a.stockUnits;
      if (a.status !== b.status) {
        if (a.status === "zero_stock") return -1;
        if (b.status === "zero_stock") return 1;
      }
      return a.bankName.localeCompare(b.bankName);
    });

    const facilityStock = allSorted.slice(0, limit);
    const displayedUnitsAvailable = facilityStock.reduce((acc, f) => acc + f.stockUnits, 0);

    return {
      totalFacilitiesFound: totalInLoc,
      totalFacilitiesInLocation: totalInLoc,
      checkedFacilitiesCount: banks.length,
      displayedFacilitiesCount: facilityStock.length,
      mappedFacilitiesCount: mappedCount,
      unmappedFacilitiesCount: unmappedCount,
      totalUnitsAvailable,
      displayedUnitsAvailable,
      componentTotals,
      bloodGroups: canonicalGroups,
      bloodGroupTotals,
      bloodGroup: canonicalGroup,
      component: filter.component || null,
      location: locationLabel,
      facilityStock,
      disclaimer,
    };
  } catch (err: any) {
    console.error("[TOOLS:queryBloodStock] Exception:", err.message);
    return {
      totalFacilitiesFound: 0,
      totalFacilitiesInLocation: 0,
      checkedFacilitiesCount: 0,
      mappedFacilitiesCount: 0,
      unmappedFacilitiesCount: 0,
      totalUnitsAvailable: 0,
      bloodGroup: canonicalGroup,
      component: filter.component || null,
      location: locationLabel,
      facilityStock: [],
      disclaimer,
      error: err.message,
    };
  }
}

/**
 * 3. Upcoming Blood Donation Camps Query
 * Safe, read-only queries against `blood_camps`.
 * Returns verified camps with valid upcoming dates.
 */
export async function queryBloodCamps(
  filter: BloodCampFilter,
  customClient?: any
): Promise<{ count: number; camps: any[]; error?: string }> {
  const supabase = await getSupabaseClient(customClient);
  if (!supabase) {
    return { count: 0, camps: [], error: "Database client unavailable" };
  }

  const limit = Math.min(Math.max(filter.limit || 10, 1), 25);
  // Current date in YYYY-MM-DD
  const today = new Date().toISOString().split("T")[0];

  try {
    let q = supabase
      .from("blood_camps")
      .select(
        "id, name, organization_name, description, address, city, date, start_time, end_time, target_units, contact_name, contact_phone, status, verified"
      )
      .eq("verified", true)
      .gte("date", today);

    if (filter.city) {
      q = q.ilike("city", `%${filter.city.trim()}%`);
    }

    if (filter.status) {
      q = q.eq("status", filter.status.trim().toLowerCase());
    } else {
      q = q.in("status", ["upcoming", "active", "scheduled"]);
    }

    q = q.order("date", { ascending: true }).limit(limit);

    const { data, error } = await q;

    if (error) {
      console.error("[TOOLS:queryBloodCamps] Database error:", error.message);
      return { count: 0, camps: [], error: error.message };
    }

    return {
      count: data ? data.length : 0,
      camps: data || [],
    };
  } catch (err: any) {
    console.error("[TOOLS:queryBloodCamps] Exception:", err.message);
    return { count: 0, camps: [], error: err.message };
  }
}

/**
 * Validates tool call payload and arguments safely.
 */
export function validateToolCall(
  toolName: string,
  args: unknown
): { valid: boolean; error?: string } {
  if (!ALLOWED_TOOL_NAMES.has(toolName)) {
    return { valid: false, error: `Tool '${toolName}' not permitted.` };
  }
  if (args !== null && args !== undefined && (typeof args !== "object" || Array.isArray(args))) {
    return { valid: false, error: "Invalid tool arguments: must be an object." };
  }
  return { valid: true };
}

export interface ProvenancePayload {
  v: 1;
  tool: string;
  thread_id?: string | null;
  user_id?: string | null;
  args: {
    city?: string;
    state?: string;
    pincode?: string;
    blood_group?: string;
    component?: string | null;
  };
  facilities: Array<{
    name: string;
    units: number;
    byComponent?: Record<string, number>;
  }>;
  totalUnits: number;
  totalFacilities: number;
  timestamp: number;
}

export async function createProvenanceReceipt(
  payload: ProvenancePayload,
  customSecret?: string
): Promise<string> {
  const secret =
    customSecret ||
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
    Deno.env.get("SUPABASE_ANON_KEY") ||
    "lifelink_provenance_secret_default_key";
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
  const dataBytes = enc.encode(JSON.stringify(payload));
  const sig = await crypto.subtle.sign("HMAC", key, dataBytes);
  const sigHex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  return btoa(JSON.stringify({ p: payload, s: sigHex }));
}

export async function verifyProvenanceReceipt(
  token: string,
  context?: { threadId?: string | null; userId?: string | null },
  customSecret?: string
): Promise<{ valid: boolean; payload?: ProvenancePayload; reason?: string }> {
  try {
    if (!token || typeof token !== "string") return { valid: false, reason: "empty_token" };
    const decoded = JSON.parse(atob(token));
    if (!decoded || !decoded.p || !decoded.s) return { valid: false, reason: "malformed_token" };

    const payload: ProvenancePayload = decoded.p;
    const sigHex = decoded.s;

    const secret =
      customSecret ||
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
      Deno.env.get("SUPABASE_ANON_KEY") ||
      "lifelink_provenance_secret_default_key";
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
      "raw",
      enc.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const sigBytes = new Uint8Array(
      sigHex.match(/.{1,2}/g)?.map((byte: string) => parseInt(byte, 16)) || []
    );
    const dataBytes = enc.encode(JSON.stringify(payload));
    const isValidSig = await crypto.subtle.verify("HMAC", key, sigBytes, dataBytes);
    if (!isValidSig) {
      return { valid: false, reason: "invalid_signature" };
    }

    // Expiration check: receipts valid for 24 hours
    const maxAgeMs = 24 * 60 * 60 * 1000;
    if (Date.now() - payload.timestamp > maxAgeMs) {
      return { valid: false, reason: "expired" };
    }

    // Thread isolation check
    if (context?.threadId && payload.thread_id && context.threadId !== payload.thread_id) {
      return { valid: false, reason: "thread_mismatch" };
    }

    // User isolation check
    if (context?.userId && payload.user_id && context.userId !== payload.user_id) {
      return { valid: false, reason: "user_mismatch" };
    }

    return { valid: true, payload };
  } catch (err: any) {
    return { valid: false, reason: `verification_exception: ${err?.message || "error"}` };
  }
}

/**
 * Live Tool Dispatcher
 * Dispatches and executes read-only queries with strict bounds.
 */
export async function dispatchTool(
  toolName: string,
  args: Record<string, unknown> = {},
  customClient?: any
): Promise<ToolDispatchResult> {
  const validation = validateToolCall(toolName, args);
  if (!validation.valid) {
    return {
      tool: toolName,
      status: "rejected",
      message: validation.error || "Tool validation failed.",
      data: null,
      executed: false,
    };
  }

  try {
    if (toolName === "blood_bank_search") {
      const res = await queryBloodBanks(
        {
          city: typeof args.city === "string" ? args.city : undefined,
          district: typeof args.district === "string" ? args.district : undefined,
          state: typeof args.state === "string" ? args.state : undefined,
          pincode: typeof args.pincode === "string" ? args.pincode : undefined,
          name: typeof args.name === "string" ? args.name : undefined,
          limit: typeof args.limit === "number" ? args.limit : 10,
        },
        customClient
      );

      return {
        tool: toolName,
        status: res.error ? "error" : res.count > 0 ? "success" : "empty",
        message: res.error
          ? `Directory search failed: ${res.error}`
          : `Found ${res.totalMatching} matching blood bank(s). Showing ${res.count}.`,
        data: res,
        executed: true,
        args,
      };
    }

    if (toolName === "blood_stock_query") {
      const res = await queryBloodStock(
        {
          city: typeof args.city === "string" ? args.city : undefined,
          state: typeof args.state === "string" ? args.state : undefined,
          pincode: typeof args.pincode === "string" ? args.pincode : undefined,
          blood_group: typeof args.blood_group === "string" ? args.blood_group : undefined,
          blood_groups: Array.isArray(args.blood_groups) ? (args.blood_groups.filter((g): g is string => typeof g === "string")) : undefined,
          component: typeof args.component === "string" ? args.component : undefined,
          limit: typeof args.limit === "number" ? args.limit : 10,
        },
        customClient
      );

      let provenanceReceipt: string | undefined = undefined;
      try {
        const receiptPayload: ProvenancePayload = {
          v: 1,
          tool: toolName,
          thread_id: typeof args._thread_id === "string" ? args._thread_id : null,
          user_id: typeof args._user_id === "string" ? args._user_id : null,
          args: {
            city: typeof args.city === "string" ? args.city : undefined,
            state: typeof args.state === "string" ? args.state : undefined,
            pincode: typeof args.pincode === "string" ? args.pincode : undefined,
            blood_group: typeof args.blood_group === "string" ? args.blood_group : undefined,
            component: typeof args.component === "string" ? args.component : undefined,
          },
          facilities: (res.facilityStock || []).slice(0, 10).map((f) => ({
            name: f.bankName,
            units: f.stockUnits,
            byComponent: f.byComponent,
          })),
          totalUnits: res.totalUnitsAvailable,
          totalFacilities: res.totalFacilitiesInLocation || res.totalFacilitiesFound,
          timestamp: Date.now(),
        };
        provenanceReceipt = await createProvenanceReceipt(receiptPayload);
      } catch (e) {
        console.error("[TOOLS] Provenance receipt generation failed:", e);
      }

      return {
        tool: toolName,
        status: res.error ? "error" : res.totalUnitsAvailable > 0 ? "success" : "empty",
        message: res.error
          ? `Stock query failed: ${res.error}`
          : `Checked ${res.totalFacilitiesFound} facilities in ${res.location}. Found ${res.totalUnitsAvailable} units.`,
        data: res,
        executed: true,
        args,
        provenance_receipt: provenanceReceipt,
      };
    }

    if (toolName === "blood_camps_list") {
      const res = await queryBloodCamps(
        {
          city: typeof args.city === "string" ? args.city : undefined,
          status: typeof args.status === "string" ? args.status : undefined,
          limit: typeof args.limit === "number" ? args.limit : 10,
        },
        customClient
      );

      return {
        tool: toolName,
        status: res.error ? "error" : res.count > 0 ? "success" : "empty",
        message: res.error
          ? `Camp search failed: ${res.error}`
          : `Found ${res.count} verified upcoming donation camp(s).`,
        data: res,
        executed: true,
        args,
      };
    }

    return {
      tool: toolName,
      status: "rejected",
      message: `Tool '${toolName}' recognized but handler not configured.`,
      data: null,
      executed: false,
    };
  } catch (err: any) {
    return {
      tool: toolName,
      status: "error",
      message: `Execution failed: ${err.message || String(err)}`,
      data: null,
      executed: false,
    };
  }
}
