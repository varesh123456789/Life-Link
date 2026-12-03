// Karishma Gateway — Live LifeLink Intelligence Tools
// Provides secure, read-only querying for:
// 1. Blood Bank Directory (blood_banks)
// 2. Live Blood Stock (blood_stock_import_staging via stock_bank_mapping)
// 3. Upcoming Blood Donation Camps (blood_camps)

import { INDIA_LOCATION_SET } from "./india_locations.ts";
export { INDIA_CITY_DISTRICT_GAZETTEER, INDIA_LOCATION_SET } from "./india_locations.ts";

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
  "pimpri-chinchwad", "pimpri chinchwad", "greater noida", "navi mumbai", "port blair",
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
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  let curr = new Array(n + 1);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    const temp = prev;
    prev = curr;
    curr = temp;
  }
  return prev[n];
}

export function findFuzzyCityMatch(word?: string | null): string | null {
  if (!word || word.length < 3) return null;
  const w = word.toLowerCase().trim();

  // Exact match in major cities or national city/district gazetteer:
  // prevents valid towns/districts (e.g. "satna", "nagaur") from fuzzy-rewriting to larger cities.
  if (COMMON_INDIAN_CITIES.includes(w) || INDIA_LOCATION_SET.has(w)) {
    return w;
  }

  let bestMatch: string | null = null;
  let minDistance = Infinity;

  for (const city of COMMON_INDIAN_CITIES) {
    if (city.length >= 5 && w.startsWith(city) && w.length - city.length <= 2) {
      return city;
    }
    if (w.length >= 5 && city.startsWith(w) && city.length - w.length <= 2) {
      return city;
    }

    const dist = levenshteinDistance(w, city);
    const maxAllowed = city.length <= 4 ? 1 : (city.length <= 6 ? 1 : 2);

    if (dist <= maxAllowed && dist < minDistance) {
      if (dist === 1 || w[0] === city[0]) {
        minDistance = dist;
        bestMatch = city;
      }
    }
  }

  return bestMatch;
}

const CITY_SYNONYM_GROUPS: Array<{ keys: string[]; clauses: string[] }> = [
  { keys: ["bangalore", "bengaluru"], clauses: ["city.ilike.%bangalore%", "city.ilike.%bengaluru%"] },
  { keys: ["gurgaon", "gurugram"], clauses: ["city.ilike.%gurgaon%", "city.ilike.%gurugram%"] },
  { keys: ["allahabad", "prayagraj"], clauses: ["city.ilike.%allahabad%", "city.ilike.%prayagraj%"] },
  { keys: ["kolkata", "calcutta"], clauses: ["city.ilike.%kolkata%", "city.ilike.%calcutta%"] },
  { keys: ["chennai", "madras"], clauses: ["city.ilike.%chennai%", "city.ilike.%madras%"] },
  { keys: ["vadodara", "baroda"], clauses: ["city.ilike.%vadodara%", "city.ilike.%baroda%"] },
  { keys: ["kochi", "cochin", "ernakulam"], clauses: ["city.ilike.%kochi%", "city.ilike.%cochin%", "city.ilike.%ernakulam%"] },
  { keys: ["thiruvananthapuram", "trivandrum"], clauses: ["city.ilike.%thiruvananthapuram%", "city.ilike.%trivandrum%"] },
  { keys: ["hubli", "hubballi"], clauses: ["city.ilike.%hubli%", "city.ilike.%hubballi%"] },
  { keys: ["belgaum", "belagavi"], clauses: ["city.ilike.%belgaum%", "city.ilike.%belagavi%"] },
  { keys: ["mysore", "mysuru"], clauses: ["city.ilike.%mysore%", "city.ilike.%mysuru%"] },
  { keys: ["mangalore", "mangaluru"], clauses: ["city.ilike.%mangalore%", "city.ilike.%mangaluru%"] },
  { keys: ["gulbarga", "kalaburagi"], clauses: ["city.ilike.%gulbarga%", "city.ilike.%kalaburagi%"] },
  { keys: ["bijapur", "vijayapura"], clauses: ["city.ilike.%bijapur%", "city.ilike.%vijayapura%"] },
  { keys: ["bellary", "ballari"], clauses: ["city.ilike.%bellary%", "city.ilike.%ballari%"] },
  { keys: ["shimoga", "shivamogga"], clauses: ["city.ilike.%shimoga%", "city.ilike.%shivamogga%"] },
  { keys: ["tumkur", "tumakuru"], clauses: ["city.ilike.%tumkur%", "city.ilike.%tumakuru%"] },
  { keys: ["hospet", "hosapete", "hospete"], clauses: ["city.ilike.%hospet%", "city.ilike.%hosapete%", "city.ilike.%hospete%"] },
  { keys: ["pondicherry", "puducherry"], clauses: ["city.ilike.%pondicherry%", "city.ilike.%puducherry%"] },
  { keys: ["visakhapatnam", "vizag"], clauses: ["city.ilike.%visakhapatnam%", "city.ilike.%vizag%"] },
  { keys: ["trichy", "tiruchirappalli"], clauses: ["city.ilike.%trichy%", "city.ilike.%tiruchirappalli%"] },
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
  let cLower = cTerm.toLowerCase().replace(/[-_]/g, " ");
  if (cLower.includes("pimpri") || cLower.includes("chinchwad")) {
    return q.or(
      "city.ilike.%pimpri%,city.ilike.%chinchwad%,address.ilike.%pimpri%,address.ilike.%chinchwad%,name.ilike.%pimpri%,name.ilike.%chinchwad%"
    );
  }
  const synGroup = CITY_SYNONYM_GROUPS.find((g) => g.keys.includes(cLower));
  if (synGroup) {
    return q.or(synGroup.clauses.join(","));
  }

  // Layer 2: Typo-tolerant fuzzy city auto-correction
  const fuzzy = findFuzzyCityMatch(cLower);
  if (fuzzy && fuzzy !== cLower) {
    const fuzzySyn = CITY_SYNONYM_GROUPS.find((g) => g.keys.includes(fuzzy));
    if (fuzzySyn) {
      return q.or(fuzzySyn.clauses.join(","));
    }
    cTerm = fuzzy.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }

  if (cTerm.length <= 4) {
    // Short town/city tokens (e.g. "Una", "Agar", "Ara", "Mau", "Diu", "Puri") must match on
    // city/district word boundaries so "%una%" never hits "Guna" or "%agar%" hits "Gandhinagar".
    const shortClauses = [
      `city.ilike.${cTerm}`,
      `city.ilike.${cTerm} %`,
      `city.ilike.% ${cTerm}`,
      `city.ilike.% ${cTerm} %`,
    ];
    if (includeAddressFallback) {
      shortClauses.push(
        `district.ilike.${cTerm}`,
        `district.ilike.${cTerm} %`,
        `district.ilike.% ${cTerm}`,
        `address.ilike.% ${cTerm},%`,
        `address.ilike.% ${cTerm} %`,
      );
    }
    return q.or(shortClauses.join(","));
  }

  if (includeAddressFallback) {
    return q.or(`city.ilike.%${cTerm}%,district.ilike.%${cTerm}%,address.ilike.%${cTerm}%`);
  }
  return q.ilike("city", `%${cTerm}%`);
}

export function normalizeBloodGroup(raw?: string): string | null {
  if (!raw) return null;
  // Normalize hyphenated words like "O-positive", "AB-negative", "A -ve"
  const s = raw
    .trim()
    .toUpperCase()
    .replace(/[-−]\s*(POS(?:ITIVE)?|NEG(?:ATIVE)?)\b/gi, " $1");

  const matchOne = (tokenPattern: string, strictSpaceMinus: boolean): "+" | "-" | null => {
    const plusRx = new RegExp(
      `(?:^|[^A-Z0-9])${tokenPattern}(?:\\s*\\+(?:\\s*VE\\b)?|\\s+POS(?:ITIVE)?\\b)(?=$|[^A-Z0-9+])`,
      "i"
    );
    const minusRx = strictSpaceMinus
      ? new RegExp(
          `(?:^|[^A-Z0-9])${tokenPattern}(?:-(?:\\s*VE\\b)?|\\s+[-−](?=$|[.,;:!?)]|\\s*(?:VE|BLOOD|GROUP|TYPE|UNIT|UNITS|STOCK|NEEDED|REQUIRED|AVAILABLE|DONOR|PLASMA|PRBC|PLATELETS|IN|FOR|AT|NEAR|ONLY)\\b)|\\s+NEG(?:ATIVE)?\\b)(?=$|[^A-Z0-9-])`,
          "i"
        )
      : new RegExp(
          `(?:^|[^A-Z0-9])${tokenPattern}(?:\\s*[-−](?:\\s*VE\\b)?|\\s+NEG(?:ATIVE)?\\b)(?=$|[^A-Z0-9-])`,
          "i"
        );

    if (plusRx.test(s)) return "+";
    if (minusRx.test(s)) return "-";
    return null;
  };

  // Check Bombay / Oh phenotypes first, then compound AB before A and B
  const ohSign = matchOne("(?:OH|O\\(H\\)|BOMBAY)", true);
  if (ohSign) return `Oh${ohSign}`;

  const abSign = matchOne("AB", false);
  if (abSign) return `AB${abSign}`;

  const aSign = matchOne("A", true);
  if (aSign) return `A${aSign}`;

  const bSign = matchOne("B", true);
  if (bSign) return `B${bSign}`;

  const oSign = matchOne("O", true);
  if (oSign) return `O${oSign}`;

  const standard = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "OH+", "OH-"];
  const stripped = s.replace(/\s+/g, "");
  if (standard.includes(stripped)) {
    return stripped.startsWith("OH") ? `Oh${stripped.slice(2)}` : stripped;
  }
  return null;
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

    // Fallback to address match when sub-area city search yields zero rows
    if (!error && (!data || data.length === 0) && filter.city && !filter.pincode) {
      let fq = supabase
        .from("blood_banks")
        .select(
          "id, source_id, name, address, city, district, state, pincode, phone, component_enabled, verified, facility_type, category, latitude, longitude",
          { count: "exact" }
        )
        .not("name", "ilike", "-%")
        .not("name", "is", null);
      fq = applyCityFilter(fq, filter.city, true);
      if (filter.state) {
        const canonState = findFuzzyStateMatch(filter.state) || filter.state;
        fq = fq.ilike("state", `%${canonState.trim()}%`);
      }
      fq = fq.order("name", { ascending: true }).limit(limit);
      const fallbackRes = await fq;
      data = fallbackRes.data;
      count = fallbackRes.count;
      error = fallbackRes.error;
    }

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

  const canonicalGroup = normalizeBloodGroup(filter.blood_group);
  const locationLabel = filter.pincode
    ? `Pincode ${filter.pincode.trim()}`
    : filter.city || filter.state || "All facilities";
  const limit = Math.min(Math.max(filter.limit || 10, 1), 20);
  const isStateScan = Boolean(filter.state && !filter.city && !filter.pincode);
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
      } else if (filter.city) {
        bq = applyCityFilter(bq, filter.city, withAddressFallback);
      } else if (filter.state) {
        bq = bq.ilike("state", `%${filter.state.trim()}%`);
      }

      return bq.order("name", { ascending: true }).range(0, scanLimit - 1);
    };

    let { data: banks, count: totalMatchingFacilities, error: bError } = await buildBankQuery(false);
    if (!bError && (!banks || banks.length === 0) && filter.city && !filter.pincode) {
      const fb = await buildBankQuery(true);
      banks = fb.data;
      totalMatchingFacilities = fb.count;
      bError = fb.error;
    }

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

        if (canonicalGroup) {
          sq = sq.eq("blood_group_canonical", canonicalGroup);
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

    // Step 4: Aggregate results per facility with component tracking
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
        component: filter.component || null,
      });
    }

    let totalUnitsAvailable = 0;
    const componentTotals: Record<string, number> = {};
    let mappedCount = 0;
    let unmappedCount = 0;

    for (const b of banks) {
      if (bankIdToSourceId.has(b.id)) {
        mappedCount++;
      } else {
        unmappedCount++;
      }
    }

    // Populate actual stock counts without double-counting components
    for (const row of stockRows) {
      const bankId = sourceIdToBankId.get(row.bank_id);
      if (bankId && facilityStockMap.has(bankId)) {
        const item = facilityStockMap.get(bankId)!;
        const count = typeof row.stock_count === "number" ? row.stock_count : parseInt(row.stock_count, 10) || 0;
        const compName = (row.component || "Whole Blood").trim();

        if (count > 0) {
          item.byComponent[compName] = (item.byComponent[compName] || 0) + count;
          item.stockUnits += count;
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
