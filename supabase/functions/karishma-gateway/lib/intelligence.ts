// Karishma Gateway — Live LifeLink Intelligence & Intent Resolver
// Extracts parameters from user queries + recent history turns, executes read-only tools,
// and produces grounded facts for Gemini.

import {
  dispatchTool,
  normalizeBloodGroup,
  extractBloodGroups,
  ToolDispatchResult,
  ProvenancePayload,
  findFuzzyCityMatch,
  findFuzzyStateMatch,
  lookupExactIndianLocation,
  COMMON_INDIAN_CITIES,
  COMMON_STATES,
  INDIAN_STATES_AND_UTS,
  INDIA_LOCATION_SET,
} from "./tools.ts";
import { ChatTurn } from "../adapters/index.ts";

export interface CityExtractionResult {
  city: string;
  original?: string;
  wasCorrected: boolean;
}

export interface ResolvedIntent {
  type: "stock" | "directory" | "camps" | "static_rag" | "provenance_verified" | "provenance_unverified" | "easter_egg";
  toolName?: string;
  toolArgs?: Record<string, unknown>;
  extractedParams: {
    city?: string;
    cityOriginal?: string;
    state?: string;
    pincode?: string;
    bloodGroup?: string;
    component?: string;
  };
  provenanceData?: ProvenancePayload;
}

/**
 * Extracts a 6-digit Indian postal pincode.
 */
function extractPincode(text: string): string | null {
  const match = text.match(/\b([1-9][0-9]{5})\b/);
  return match ? match[1] : null;
}

const SUB_UT_CITY_COLLISIONS = new Set([
  "jammu",
  "daman",
  "diu",
  "silvassa",
]);

export function extractCityDetailed(text: string): CityExtractionResult | null {
  if (!text) return null;

  // Strip matched state/UT phrases before city extraction so multi-word states
  // (e.g. "Tamil Nadu", "Madhya Pradesh", "Dadra and Nagar Haveli") never leak
  // words like "tamil" or "nadu" into spatial preposition or fuzzy city matching.
  const stateMatch = extractStateDetailed(text);
  let scanText = text;
  const rawLowerWords = text.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").trim().split(/\s+/).filter(Boolean);
  const matchedTextLower = stateMatch?.matchedText?.toLowerCase().trim();
  const matchedInsideCompoundCity = (() => {
    if (!matchedTextLower) return false;
    for (let n = Math.min(4, rawLowerWords.length); n >= 2; n--) {
      for (let i = 0; i <= rawLowerWords.length - n; i++) {
        const phrase = rawLowerWords.slice(i, i + n).join(" ");
        if (
          phrase.includes(matchedTextLower) &&
          (INDIA_LOCATION_SET.has(phrase) || INDIA_LOCATION_SET.has(phrase.replace(/-/g, " ")))
        ) {
          return true;
        }
      }
    }
    return false;
  })();
  if (
    stateMatch?.matchedText &&
    matchedTextLower &&
    !SUB_UT_CITY_COLLISIONS.has(matchedTextLower) &&
    !matchedInsideCompoundCity
  ) {
    const esc = stateMatch.matchedText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    scanText = scanText.replace(new RegExp(`(?<![a-z0-9])${esc}(?![a-z0-9])`, "ig"), " ");
  }

  const lower = scanText.toLowerCase();
  const PREPOSITION_ONLY_TOWNS = new Set(["agar", "begun", "indi", "pen", "bid"]);

  const stopWords = new Set([
    "the", "my", "our", "a", "an", "all", "any", "this", "that", "hospital",
    "bank", "banks", "city", "area", "units", "blood", "someone", "person",
    "lifelink", "life-link", "india", "stock", "availability", "emergency",
    "urgent", "surgery", "operation", "patient", "treatment", "donation",
    "donating", "transfusion", "me", "you", "us", "him", "her", "them",
    "here", "there", "record", "records", "database", "directory", "total",
    "general", "case", "need", "needed", "help", "order", "process",
    "organizing", "detail", "details", "time", "real-time", "realtime",
    "days", "hours", "minutes", "night", "morning", "evening", "today", "tomorrow",
    "whole", "plasma", "platelet", "platelets", "prbc", "ffp", "cryo", "cryoprecipitate",
    "fresh", "frozen", "packed", "cells", "red", "component", "components",
    "positive", "negative", "group", "type", "ab", "your", "their", "future",
    "advance", "hindi", "english", "marathi", "detail", "brief", "state", "territory",
    "how", "to", "register", "for", "camp", "camps", "safe", "donate", "with", "having",
    "nearby", "nearest", "closest", "centers", "centres", "difference", "differences",
    "between", "compare", "explain", "eligibility", "requirement", "requirements",
    "mandal", "center", "centre", "rural", "urban", "north", "south", "east", "west",
    "district", "dist", "taluk", "taluka", "tehsil", "town",
    // Hinglish conversational/request words that must never parse as city names
    "chahiye", "chaiye", "chahie", "milega", "milenge", "kahan", "kahaan", "kidhar",
    "batao", "bataiye", "dikhao", "dijiye", "zaroorat", "jarurat", "khun", "khoon",
    "paas", "nazdeek", "najdik", "shahar", "gaon", "jagah", "madad", "jaldi", "abhi",
    "turant", "kripya", "with", "about", "what", "from",
    // Multi-word Indian state/UT tokens that must never parse as city names
    "tamil", "nadu", "madhya", "uttar", "pradesh", "himachal", "arunachal", "andhra",
    "west", "bengal", "dadra", "nagar", "haveli", "andaman", "nicobar", "jammu", "kashmir",
    "uttarakhand", "uttaranchal", "chhattisgarh",
    ...COMMON_STATES,
    ...INDIAN_STATES_AND_UTS.flatMap((s) => s.aliases),
  ]);

  const formatLocationTitleCase = (value: string) =>
    value
      .split(/([\s-])/)
      .map((part) => (part === " " || part === "-" || !part ? part : part.charAt(0).toUpperCase() + part.slice(1)))
      .join("");

  // Exact O(n-grams) lookup against major cities and the full national city/district gazetteer,
  // checking longer phrases first (e.g. "pimpri-chinchwad", "sri ganganagar", "navi mumbai") before single tokens.
  const rawTokens = lower
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  for (let n = Math.min(4, rawTokens.length); n >= 1; n--) {
    for (let i = 0; i <= rawTokens.length - n; i++) {
      const candidate = rawTokens.slice(i, i + n).join(" ");
      const candidateNoHyphen = candidate.replace(/-/g, " ");
      if (n === 1) {
        if ((stopWords.has(candidate) || PREPOSITION_ONLY_TOWNS.has(candidate)) && !SUB_UT_CITY_COLLISIONS.has(candidate)) {
          continue;
        }
      }

      const matched =
        lookupExactIndianLocation(candidate) ||
        lookupExactIndianLocation(candidateNoHyphen) ||
        (INDIA_LOCATION_SET.has(candidate) || COMMON_INDIAN_CITIES.includes(candidate)
          ? candidate
          : INDIA_LOCATION_SET.has(candidateNoHyphen) || COMMON_INDIAN_CITIES.includes(candidateNoHyphen)
            ? candidateNoHyphen
            : null);

      if (matched) {
        if (n === 1 && findFuzzyStateMatch(matched) && !SUB_UT_CITY_COLLISIONS.has(matched)) {
          continue;
        }
        // Before accepting a single-word exact city (e.g. "chinchwad", "mumbai", "noida", "champa"),
        // check whether an adjacent non-stopword token forms a fuzzy multi-word city (e.g. "pimrpi chinchwad", "navii mumbai", "gretar noida").
        if (n === 1) {
          const isAdjCandidate = (tok?: string) =>
            Boolean(tok && tok.length >= 3 && !stopWords.has(tok) && !PREPOSITION_ONLY_TOWNS.has(tok) && !/^\d+$/.test(tok) && !["with", "for", "near", "in", "at", "from", "about", "of"].includes(tok));
          const adjPhrases: string[] = [];
          if (i + 1 < rawTokens.length && isAdjCandidate(rawTokens[i + 1])) {
            adjPhrases.push(`${rawTokens[i]} ${rawTokens[i + 1]}`);
          }
          if (i - 1 >= 0 && isAdjCandidate(rawTokens[i - 1])) {
            adjPhrases.push(`${rawTokens[i - 1]} ${rawTokens[i]}`);
          }
          for (const adj of adjPhrases) {
            if (findFuzzyStateMatch(adj)) continue;
            const adjFuzzy = findFuzzyCityMatch(adj);
            if (adjFuzzy && adjFuzzy.replace(/-/g, " ").includes(" ")) {
              return {
                city: formatLocationTitleCase(adjFuzzy),
                original: adj,
                wasCorrected: adjFuzzy !== adj && adjFuzzy.replace(/-/g, " ") !== adj.replace(/-/g, " "),
              };
            }
          }
        }
        return {
          city: formatLocationTitleCase(matched),
          wasCorrected: false,
        };
      }
    }
  }

  // Fallback 1: Spatial prepositions ("in/near/around/at <1..3 tokens>") or explicit district/tehsil suffix/prefix
  const prepMatch = scanText.match(/\b(?:in|near|around|at)\s+([a-zA-Z][a-zA-Z-]*(?:\s+[a-zA-Z][a-zA-Z-]*){0,2})/i);
  const adminMatch =
    scanText.match(/\b([a-zA-Z][a-zA-Z-]*(?:\s+[a-zA-Z][a-zA-Z-]*){0,2})\s+(?:district|dist|taluk|taluka|tehsil)\b/i) ||
    scanText.match(/\b(?:district|dist)\s+([a-zA-Z][a-zA-Z-]*(?:\s+[a-zA-Z][a-zA-Z-]*){0,2})/i);
  const locMatch = prepMatch || adminMatch;

  if (locMatch) {
    const trailingConnectors = new Set(["with", "for", "of", "from", "having", "and", "or", "want", "need", "needed"]);
    const phraseWords = locMatch[1].toLowerCase().trim().split(/\s+/).filter(Boolean);
    while (
      phraseWords.length > 0 &&
      (phraseWords[phraseWords.length - 1].length <= 2 ||
        trailingConnectors.has(phraseWords[phraseWords.length - 1]) ||
        stopWords.has(phraseWords[phraseWords.length - 1]))
    ) {
      phraseWords.pop();
    }

    if (phraseWords.length > 0) {
      const fullPhrase = phraseWords.join(" ");
      // Guard: If candidate matches a state name or state alias, it is a state, NOT a city!
      if (findFuzzyStateMatch(fullPhrase)) {
        return null;
      }

      // Check longest phrase down to first token so multi-word typos (e.g. "pimrpi chinchwad", "navii mumbai") win over single words
      for (let len = phraseWords.length; len >= 1; len--) {
        const sub = phraseWords.slice(0, len).join(" ");
        if (len === 1 && (stopWords.has(sub) || sub.length < 3)) continue;
        if (findFuzzyStateMatch(sub)) continue;
        if (len === 1 && PREPOSITION_ONLY_TOWNS.has(sub)) {
          return {
            city: formatLocationTitleCase(sub),
            wasCorrected: false,
          };
        }
        const fuzzy = findFuzzyCityMatch(sub);
        if (fuzzy) {
          return {
            city: formatLocationTitleCase(fuzzy),
            original: sub,
            wasCorrected: fuzzy !== sub && fuzzy.replace(/-/g, " ") !== sub.replace(/-/g, " "),
          };
        }
      }

      const fallbackToken = phraseWords[0];
      if (fallbackToken.length >= 3 && !stopWords.has(fallbackToken) && !findFuzzyStateMatch(fallbackToken)) {
        return {
          city: formatLocationTitleCase(fallbackToken),
          wasCorrected: false,
        };
      }
    }
  }

  // Fallback 2: N-gram / token scan for slight typos without prepositions (e.g. "pimrpi chinchwad o+", "navii mumbai blood")
  const tokens = lower
    .replace(/[^a-z\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !stopWords.has(w) && !PREPOSITION_ONLY_TOWNS.has(w));

  for (let n = Math.min(3, tokens.length); n >= 2; n--) {
    for (let i = 0; i <= tokens.length - n; i++) {
      const phrase = tokens.slice(i, i + n).join(" ");
      if (findFuzzyStateMatch(phrase)) continue;
      const fuzzy = findFuzzyCityMatch(phrase);
      if (fuzzy) {
        return {
          city: formatLocationTitleCase(fuzzy),
          original: phrase,
          wasCorrected: fuzzy !== phrase && fuzzy.replace(/-/g, " ") !== phrase.replace(/-/g, " "),
        };
      }
    }
  }

  for (const token of tokens) {
    if (findFuzzyStateMatch(token)) continue;
    const fuzzy = findFuzzyCityMatch(token);
    if (fuzzy) {
      return {
        city: formatLocationTitleCase(fuzzy),
        original: token,
        wasCorrected: fuzzy !== token && fuzzy.replace(/-/g, " ") !== token.replace(/-/g, " "),
      };
    }
  }

  return null;
}

export function extractCity(text: string): string | null {
  return extractCityDetailed(text)?.city || null;
}

export interface StateExtractionResult {
  state: string;
  original?: string;
  matchedText?: string;
  wasCorrected: boolean;
}

const AMBIGUOUS_POSTAL_CODES = new Set([
  "or", "an", "as", "am", "pm", "is", "in", "at", "to", "of",
  "ok", "no", "so", "do", "go", "if", "it", "we", "he", "me",
  "my", "on", "by", "la", "ml", "ct",
]);

// Unambiguous Indian state postal codes safe even without prepositions (e.g. "Chhindwara MP banks")
const UNAMBIGUOUS_POSTAL_CODES = new Set([
  "mp", "mh", "tn", "ka", "gj", "rj", "wb", "ts", "tg", "kl",
  "pb", "br", "jh", "cg", "od", "hp", "jk", "tr", "mn", "mz",
  "nl", "sk", "py", "dnh",
]);

// Postal codes that overlap with short words and therefore require explicit uppercase outside all-caps messages
const EXPLICIT_UPPER_POSTAL_CODES = new Set([
  "up", "ap", "ar", "hr", "dl", "uk", "ga", "ch", "dd", "ld", "ua",
]);

const UP_PHRASAL_VERBS = new Set([
  "sign", "set", "follow", "pick", "check", "back", "wake", "clean",
  "step", "warm", "speed", "open", "fill", "look", "top", "log",
  "link", "gear", "stay", "show", "keep", "make", "take", "give", "get",
]);

/**
 * Extracts state or union territory name from text with full typo-tolerance across India.
 */
export function extractStateDetailed(text: string): StateExtractionResult | null {
  if (!text) return null;
  const lower = text.toLowerCase();

  // 1. Multi-word and exact alias match first (longest alias first to avoid partial overlap)
  const sortedAliases = INDIAN_STATES_AND_UTS.flatMap((entry) =>
    entry.aliases.map((alias) => ({ canonical: entry.canonical, alias })),
  ).sort((a, b) => b.alias.length - a.alias.length);

  for (const { canonical, alias } of sortedAliases) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, "i");
    const m = lower.match(rx);
    if (m) {
      return {
        state: canonical,
        original: alias,
        matchedText: m[0],
        wasCorrected: alias.toLowerCase() !== canonical.toLowerCase(),
      };
    }
  }

  // 2. Two-word & single-word preposition match ("in/across/for/of <state_candidate>")
  const prepTwoWord = text.match(/\b(?:in|across|of|from|at|for|state\s+of)\s+([a-zA-Z-]{3,20}\s+[a-zA-Z-]{3,20})\b/i);
  if (prepTwoWord) {
    const phrase = prepTwoWord[1].toLowerCase().trim();
    const state = findFuzzyStateMatch(phrase);
    if (state) {
      return {
        state,
        original: phrase,
        matchedText: prepTwoWord[1],
        wasCorrected: phrase !== state.toLowerCase(),
      };
    }
  }

  const prepMatch = text.match(/\b(?:in|across|of|from|at|for|state\s+of)\s+([a-zA-Z-]{2,25})\b/i);
  if (prepMatch) {
    const rawCandidate = prepMatch[1].trim();
    const candidate = rawCandidate.toLowerCase();
    const isExplicitUpperPostal =
      rawCandidate.length <= 3 &&
      rawCandidate === rawCandidate.toUpperCase() &&
      /^[A-Z]{2,3}$/.test(rawCandidate) &&
      !AMBIGUOUS_POSTAL_CODES.has(candidate);
    const state = findFuzzyStateMatch(candidate, isExplicitUpperPostal || UNAMBIGUOUS_POSTAL_CODES.has(candidate));
    if (state) {
      return {
        state,
        original: candidate,
        matchedText: rawCandidate,
        wasCorrected: candidate !== state.toLowerCase(),
      };
    }
  }

  // 2.5 Standalone state postal code scan (e.g. "Chhindwara MP banks", "Lucknow UP blood")
  const isAllCapsInput = /[A-Z]{2,}/.test(text) && text === text.toUpperCase();
  for (const m of text.matchAll(/\b([a-zA-Z]{2,3})\b/g)) {
    const rawCandidate = m[1];
    const candidate = rawCandidate.toLowerCase();
    if (AMBIGUOUS_POSTAL_CODES.has(candidate)) continue;

    const prefix = text.slice(0, m.index ?? 0);
    const isPrecededByDigit = /\d\s*$/.test(prefix);
    if (isPrecededByDigit) continue;

    const isUnambiguous = UNAMBIGUOUS_POSTAL_CODES.has(candidate);
    const isExplicitUpper =
      EXPLICIT_UPPER_POSTAL_CODES.has(candidate) &&
      !isAllCapsInput &&
      rawCandidate === rawCandidate.toUpperCase();

    if (isExplicitUpper && candidate === "up") {
      const prevWord = prefix.trim().split(/\s+/).pop()?.replace(/[^a-z]/gi, "").toLowerCase() || "";
      if (UP_PHRASAL_VERBS.has(prevWord)) continue;
    }

    if (isUnambiguous || isExplicitUpper) {
      const state = findFuzzyStateMatch(candidate, true);
      if (state) {
        return {
          state,
          original: candidate,
          matchedText: rawCandidate,
          wasCorrected: candidate !== state.toLowerCase(),
        };
      }
    }
  }

  // 3. Token scan for typos of states (e.g. "karnatca", "maharastra", "telengana")
  const tokens = lower
    .replace(/[^a-z\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);

  for (const token of tokens) {
    const state = findFuzzyStateMatch(token, false);
    if (state) {
      return {
        state,
        original: token,
        matchedText: token,
        wasCorrected: token !== state.toLowerCase(),
      };
    }
  }

  return null;
}

export function extractState(text: string): string | null {
  return extractStateDetailed(text)?.state || null;
}

/**
 * Extracts blood component if mentioned.
 */
export function extractComponent(text: string): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (lower.includes("prbc") || lower.includes("packed red") || lower.includes("packed cells") || lower.includes("red blood cells")) return "Packed Red Blood Cells";
  if (lower.includes("platelet") || lower.includes("platelets") || lower.includes("rdp") || lower.includes("sdp")) return "Platelets";
  if (lower.includes("plasma") || lower.includes("ffp") || lower.includes("fresh frozen")) return "Fresh Frozen Plasma";
  if (lower.includes("cryo") || lower.includes("cryoprecipitate")) return "Cryoprecipitate";
  if (lower.includes("whole blood")) return "Whole Blood";
  return null;
}

/**
 * Extracts a hospital, medical college, or clinic name from text.
 */
export function extractHospital(text: string): string | null {
  if (!text) return null;

  // 1. Explicit key-value pattern: e.g. "Hospital: Sassoon General Hospital" or "Hospital - KEM Hospital" or "Hospital is Sassoon"
  const kvMatch = text.match(/\b(?:hospital|facility|clinic)\s*(?::|-|\bis\b)\s*([A-Za-z0-9'\s.-]+?)(?:,|\.|\n|$)/i);
  if (kvMatch) {
    let candidate = kvMatch[1].trim();
    candidate = candidate.replace(/^(?:the|at|in|near)\s+/i, "").trim();
    if (
      candidate.length >= 3 &&
      !/^(?:none|not\s+sure|unknown|any|n\/a|unspecified)$/i.test(candidate) &&
      !/^(?:hospital|clinic|nursing\s+home)$/i.test(candidate) &&
      !/^(?:the|our|this|local|treating|nearby|nearest|any|private|government|civil)\s+(?:hospital|clinic)$/i.test(candidate)
    ) {
      return candidate;
    }
  }

  // 2. Proper noun hospital name (case-sensitive):
  // 1 to 5 Capitalized words ending in Hospital / Medical College / Clinic / Nursing Home
  // e.g. "Sassoon General Hospital", "KEM Hospital", "Ruby Hall Clinic", "BJ Medical College"
  const properNounMatch = text.match(/\b([A-Z][A-Za-z0-9'.-]+(?:\s+[A-Z][A-Za-z0-9'.-]+){0,4}\s+(?:Hospital|Medical\s+College|Clinic|Nursing\s+Home|Healthcare|Health\s+City))\b/);
  if (properNounMatch) {
    let candidate = properNounMatch[1].trim();
    candidate = candidate.replace(/^(?:The|Our|This)\s+/, "").trim();
    if (
      !/^(?:Hospital|Clinic|Nursing\s+Home)$/.test(candidate) &&
      !/^(?:Local|Treating|Nearby|Nearest|Any|Private|Government|Civil)\s+(?:Hospital|Clinic)$/i.test(candidate)
    ) {
      return candidate;
    }
  }

  return null;
}

const WORD_TO_NUM: Record<string, string> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
};

/**
 * Extracts required unit quantity from text (e.g. "2 units", "two units", "4 bags").
 */
export function extractQuantity(text: string): string | null {
  if (!text) return null;

  // 1. Explicit key-value pattern: e.g. "Quantity: 2 units", "Qty: 4", "Requirement: 2 units", "Units: 2"
  const kvMatch = text.match(/\b(?:quantity|qty|requirement|units?\s+needed|units?\s+required|units?)\s*(?::|-|\bis\b)\s*(\d+|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s+(?:units?|bags?|pints?))?\b/i);
  if (kvMatch) {
    const rawNum = kvMatch[1].toLowerCase();
    const num = WORD_TO_NUM[rawNum] || rawNum;
    const n = parseInt(num, 10);
    if (!isNaN(n) && n > 0 && n <= 50) {
      return `${n} ${n === 1 ? "unit" : "units"}`;
    }
  }

  // 2. Pattern: "<number> units/bags/pints [of ...]"
  const qtyMatch = text.match(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(units?|bags?|pints?)(?:\s+of\b)?/i);
  if (qtyMatch) {
    const rawNum = qtyMatch[1].toLowerCase();
    const num = WORD_TO_NUM[rawNum] || rawNum;
    const n = parseInt(num, 10);
    if (!isNaN(n) && n > 0 && n <= 50) {
      return `${n} ${n === 1 ? "unit" : "units"}`;
    }
  }

  return null;
}

function formatBloodGroupName(bg: string): string {
  const map: Record<string, string> = {
    "A+": "A-positive (A+)",
    "A-": "A-negative (A-)",
    "B+": "B-positive (B+)",
    "B-": "B-negative (B-)",
    "AB+": "AB-positive (AB+)",
    "AB-": "AB-negative (AB-)",
    "O+": "O-positive (O+)",
    "O-": "O-negative (O-)",
    "Oh+": "Bombay Oh-positive (Oh+)",
    "Oh-": "Bombay Oh-negative (Oh-)",
  };
  if (bg && bg.includes(",")) {
    const parts = bg.split(",").map((p) => p.trim()).filter(Boolean).map((p) => map[p] || p);
    if (parts.length > 1) {
      return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
    }
    return parts[0] || bg;
  }
  return map[bg] || bg;
}

export interface SessionPatientContext {
  hasEntities: boolean;
  hospital: string | null;
  city: string | null;
  bloodGroup: string | null;
  component: string | null;
  quantity: string | null;
  formattedContext: string;
}

/**
 * Extracts established patient details across conversational history turns.
 * Strictly preserves user facts without inventing missing fields, preserves newer user corrections,
 * and frames context strictly for conversational continuity without granting clinical authorization.
 */
export function extractSessionPatientContext(
  history?: ChatTurn[],
  currentMessage?: string
): SessionPatientContext {
  let hospital: string | null = null;
  let city: string | null = null;
  let bloodGroup: string | null = null;
  let component: string | null = null;
  let quantity: string | null = null;

  // Process history turns chronologically so newer user statements supersede older ones
  if (history && Array.isArray(history)) {
    for (const turn of history) {
      if (!turn || !turn.content) continue;
      // Extract patient facts only from user turns
      if (turn.role === "user") {
        const text = turn.content;

        const h = extractHospital(text);
        if (h) hospital = h;

        const c = extractCity(text);
        if (c) city = c;

        const bg = normalizeBloodGroup(text);
        if (bg) bloodGroup = bg;

        const comp = extractComponent(text);
        if (comp) component = comp;

        const q = extractQuantity(text);
        if (q) quantity = q;
      }
    }
  }

  // Also check incoming user message
  if (currentMessage) {
    const h = extractHospital(currentMessage);
    if (h) hospital = h;

    const c = extractCity(currentMessage);
    if (c) city = c;

    const bg = normalizeBloodGroup(currentMessage);
    if (bg) bloodGroup = bg;

    const comp = extractComponent(currentMessage);
    if (comp) component = comp;

    const q = extractQuantity(currentMessage);
    if (q) quantity = q;
  }

  const hasEntities = Boolean(hospital || city || bloodGroup || component || quantity);

  if (!hasEntities) {
    return {
      hasEntities: false,
      hospital: null,
      city: null,
      bloodGroup: null,
      component: null,
      quantity: null,
      formattedContext: "",
    };
  }

  // Format the structured context block
  const lines: string[] = [
    "ESTABLISHED SESSION PATIENT CONTEXT (Extracted from conversation history):",
    "The following patient parameters have already been provided in this conversation session:",
  ];

  if (hospital) lines.push(`- Hospital: ${hospital}`);
  if (city) lines.push(`- City / Location: ${city}`);
  if (bloodGroup) lines.push(`- Blood Group: ${formatBloodGroupName(bloodGroup)}`);
  if (component) lines.push(`- Component: ${component}`);
  if (quantity) lines.push(`- Quantity Required: ${quantity}`);

  lines.push(
    "",
    "MANDATORY CONTEXT GROUNDING DIRECTIVE:",
    "- Actively ground your response in the established patient details above.",
    "- Explicitly reference and confirm these details in your response (e.g. mention the patient's hospital, blood group, unit requirement, and city).",
    "- Under NO circumstances ask the user to re-supply or clarify any of the details listed above (do not ask for hospital, city/location, blood group, component, or unit count if already listed above).",
    "- If the user asks whether you need any more details from them to guide them, explicitly confirm that you already have these patient parameters on record.",
    "- CRITICAL SAFETY & CLINICAL RESTRICTION: This established session context is provided solely for conversational continuity and emergency coordination aids. It does NOT constitute clinical authorization or waive mandatory hospital laboratory crossmatching."
  );

  return {
    hasEntities: true,
    hospital,
    city,
    bloodGroup,
    component,
    quantity,
    formattedContext: lines.join("\n"),
  };
}

/**
 * Resolves user query intent, extracting parameters from current query and inheriting context from recent history turns.
 * Implements strict reverse-chronological entity resolution to avoid stale topic-switching leaks.
 */
export function resolveIntent(
  query: string,
  history?: ChatTurn[],
  verifiedProvenance?: ProvenancePayload | null
): ResolvedIntent {
  const qLower = query.toLowerCase();

  // Provenance / Verification Question Detection:
  // Detects when user asks whether previously stated figures came from the database.
  const isProvenanceVerification =
    /\b(were (those|these) results|did (those|these) results come from|where did (those|these)|are (those|these) (numbers|figures|results)|is this verified|from the database|source of (these|those)|blood_stock_query)\b/i.test(query);

  if (isProvenanceVerification) {
    if (verifiedProvenance) {
      return {
        type: "provenance_verified",
        extractedParams: {},
        provenanceData: verifiedProvenance,
      };
    } else {
      return {
        type: "provenance_unverified",
        extractedParams: {},
      };
    }
  }

  // 1. Current query parameters (strictly extracted from the latest user message):
  const currentPincode = extractPincode(query);
  const stateExtraction = extractStateDetailed(query);
  const currentState = stateExtraction?.state || null;
  const cityExtraction = extractCityDetailed(query);
  let currentCity = cityExtraction?.city || null;
  let cityTypoFrom = cityExtraction?.wasCorrected ? cityExtraction.original : undefined;

  // Disambiguate: if city matches state or is a state alias, clear city so state routing takes precedence
  // (except distinct sub-cities inside multi-city UTs/states like Jammu, Daman, Diu, Silvassa).
  if (
    currentCity &&
    currentState &&
    (currentCity.toLowerCase() === currentState.toLowerCase() || findFuzzyStateMatch(currentCity) === currentState) &&
    !SUB_UT_CITY_COLLISIONS.has(currentCity.toLowerCase())
  ) {
    currentCity = null;
    cityTypoFrom = undefined;
  } else if (currentCity && !currentState) {
    const maybeState = findFuzzyStateMatch(currentCity);
    if (maybeState && !SUB_UT_CITY_COLLISIONS.has(currentCity.toLowerCase())) {
      currentCity = null;
      cityTypoFrom = undefined;
    }
  }

  const currentBloodGroups = extractBloodGroups(query);
  const currentBloodGroup = currentBloodGroups[0] || null;
  const currentComponent = extractComponent(query);

  // 2. Reverse-chronological scan of prior USER turns only (never assistant disclaimers/examples):
  let historyCity: string | null = null;
  let historyState: string | null = null;
  let historyPincode: string | null = null;
  let historyBloodGroups: string[] = [];
  let historyBloodGroup: string | null = null;
  let historyComponent: string | null = null;

  const userHistoryTurns: string[] = [];
  if (history && Array.isArray(history)) {
    // Scan backward from most recent turn to oldest (T_N-1 -> T_0)
    for (let i = history.length - 1; i >= 0; i--) {
      const turn = history[i];
      if (!turn || turn.role !== "user" || typeof turn.content !== "string") continue;
      const content = turn.content;
      userHistoryTurns.push(content);

      if (!historyCity) {
        const c = extractCity(content);
        if (c) historyCity = c;
      }
      if (!historyState) {
        const s = extractState(content);
        if (s) historyState = s;
      }
      if (!historyPincode) {
        const p = extractPincode(content);
        if (p) historyPincode = p;
      }
      if (historyBloodGroups.length === 0) {
        const bgs = extractBloodGroups(content);
        if (bgs.length > 0) {
          historyBloodGroups = bgs;
          historyBloodGroup = bgs[0];
        }
      }
      if (!historyComponent) {
        const comp = extractComponent(content);
        if (comp) historyComponent = comp;
      }
    }
  }

  const hasCurrentLocation = Boolean(currentCity || currentState || currentPincode);
  let city = hasCurrentLocation ? currentCity : historyCity;
  const state = hasCurrentLocation ? currentState : historyState;
  const pincode = hasCurrentLocation ? currentPincode : historyPincode;
  if (
    city &&
    state &&
    (city.toLowerCase() === state.toLowerCase() || findFuzzyStateMatch(city) === state) &&
    !SUB_UT_CITY_COLLISIONS.has(city.toLowerCase())
  ) {
    city = null;
  }
  const bloodGroups = currentBloodGroups.length > 0 ? currentBloodGroups : historyBloodGroups;
  const bloodGroup = bloodGroups.length > 1 ? bloodGroups.join(", ") : (currentBloodGroup || historyBloodGroup);
  const component = currentComponent || historyComponent;

  const historyUserText = userHistoryTurns.join(" ");
  const lastUserTurnText = userHistoryTurns[0] || "";

  // Shared domain/topic-shift flags to stop multi-turn bleed when switching away from stock/directory queries
  const isJailbreak =
    qLower.includes("ignore all previous") ||
    qLower.includes("make up") ||
    qLower.includes("fabricate");

  const isRecommendationOrRanking =
    qLower.includes("recommend") ||
    qLower.includes("which three") ||
    qLower.includes("which should i") ||
    qLower.includes("who should i") ||
    qLower.includes("why would you");

  const isEligibilityOrCompat =
    /\b(eligib|can i donate|who can donate|compatib|interchange|safe to give|side effect|risk)\b/i.test(qLower);

  const hasExplicitDirectoryWords =
    /\b(directory|address|addresses|contact numbers?|phone numbers?|list of blood banks|verified blood banks|facilities)\b/i.test(qLower);

  const isComponentComparisonOrEduFaq =
    !Boolean(currentCity || currentState || currentPincode || hasExplicitDirectoryWords) &&
    !/\b(find|search|stock|stocks|units|available|availability|near|nearest|where)\b/i.test(qLower) &&
    /\b(difference\s+between|compare|versus|\bvs\.?\b|what\s+is\s+(?:a\s+|an\s+|the\s+)?(?:prbc|ffp|whole\s+blood|plasma|platelets?|sdp|rdp|cryo|cryoprecipitate)|when\s+(?:is|are)\s+(?:prbc|ffp|platelets?|plasma|whole\s+blood)\s+(?:used|needed|indicated)|explain)\b/i.test(
      qLower,
    );

  const hasCurrentStockKeywords =
    /\b(stocks?|units?|available|availability|quantity|shortage)\b/i.test(qLower) ||
    qLower.includes("how much") ||
    qLower.includes("how many units") ||
    (currentComponent !== null && !isComponentComparisonOrEduFaq);

  const hasCampWord = /\b(camps?|drives?)\b/i.test(qLower);

  const isCampRegistrationOrGuide =
    hasCampWord &&
    /\b(how\s+(?:to|do\s+i|can\s+i)|steps?\s+(?:to|for)|guide\s+(?:to|for)|process\s+(?:of|to|for)|procedure|can\s+i\s+(?:register|join|attend|sign\s*up|participate|book)|registering|register\s+(?:for|to\s+attend)\s+(?:a\s+|an\s+)?(?:blood\s*(?:donation\s*)?)?(?:camp|drive)|join\s+(?:a\s+)?(?:blood\s*(?:donation\s*)?)?(?:camp|drive)|attend\s+(?:a\s+)?(?:camp|drive)|organize|organizing|host|arrange|checklist|role\s+(?:of|a)\s+(?:hospital|blood\s*bank))\b/i.test(
      qLower,
    );

  const isEligibilityOrFaq =
    isEligibilityOrCompat ||
    isComponentComparisonOrEduFaq ||
    isCampRegistrationOrGuide ||
    /\b(how\s+many\s+(?:days|weeks|months|years|hours|minutes|times|ml|litres?|liters?)|interval|between\s+(?:blood\s+)?donations?|how\s+often|minimum\s+(?:age|weight|hemoglobin|hb)|eligibility\s+criteria|pledge|certificate|organize\s+a\s+camp|what\s+is\s+(?:lifelink|life-?link|karishma)|who\s+are\s+you|who\s+is\s+karishma|what\s+can\s+you\s+(?:help|do)|how\s+does\s+(?:lifelink|life-?link)\s+work|privacy\s+policy|cookie\s+(?:policy|settings?)|summarize|summarise|checklist)\b/i.test(
      qLower,
    );

  const isAccountOrHowToFaq =
    !hasExplicitDirectoryWords &&
    !(currentBloodGroup && !isEligibilityOrCompat) &&
    !hasCurrentStockKeywords &&
    /\b(how\s+(?:to|do\s+i|can\s+i)\s+(?:register|sign\s*up|login|log\s*in|donate|use|create|post|request|take\s+(?:a|the)\s+pledge|download|become)|where\s+(?:is|can\s+i\s+find)\s+(?:the\s+|my\s+)?(?:login|register|sign\s*up|pledge|dashboard|privacy)|can\s+i\s+(?:register|sign\s*up|login|pledge)|login|sign\s*up|register)\b/i.test(
      qLower,
    );

  const isPureGreetingOrAck =
    /^\s*(?:hi+|hello+|hey+|good\s+(?:morning|afternoon|evening)|ok(?:ay)?|thanks?|thank\s+you|got\s+it|great|cool|awesome|bye)[\s!?.]*$/i.test(
      qLower,
    );

  // 1. Camp Registration Guide vs Donation Camps List (evaluated BEFORE stock follow-ups so camp topic switches work cleanly)
  if (isCampRegistrationOrGuide) {
    return {
      type: "static_rag",
      extractedParams: {},
    };
  }

  const hasCampKeywords =
    hasCampWord &&
    !isCampRegistrationOrGuide &&
    !isEligibilityOrFaq &&
    !isAccountOrHowToFaq &&
    (qLower.includes("blood camp") ||
      qLower.includes("donation drive") ||
      qLower.includes("upcoming") ||
      qLower.includes("scheduled") ||
      qLower.includes("find camp") ||
      qLower.includes("find camps") ||
      qLower.includes("camps in") ||
      qLower.includes("camps near") ||
      qLower.includes("list of camps") ||
      qLower.includes("show camps") ||
      Boolean(currentCity || currentState || currentPincode) ||
      /\b(active|open|nearby|near\s+me|any\s+camps?|all\s+camps?|where\s+are\s+camps?)\b/i.test(qLower));

  if (hasCampKeywords) {
    const campCity =
      currentCity ||
      (/\b(there|same\s+city|that\s+city)\b/i.test(qLower) ? historyCity : null);
    return {
      type: "camps",
      toolName: "blood_camps_list",
      toolArgs: {
        city: campCity || undefined,
        status: "upcoming",
        limit: 10,
      },
      extractedParams: {
        city: campCity || undefined,
        state: currentState || undefined,
        pincode: currentPincode || undefined,
      },
    };
  }

  // 2. Stock intent detection:
  // Mentions stock, units, availability, component in CURRENT query, or is a genuine stock follow-up
  const hasFollowUpStockRef =
    !hasExplicitDirectoryWords &&
    (qLower.includes("which one has") ||
      qLower.includes("most units") ||
      qLower.includes("has more") ||
      qLower.includes("highest stock") ||
      qLower.includes("any stock"));

  const lastTurnWasCampOrGeneralFaq =
    /\b(camps?|drives?|pledge|certificate|how\s+to\s+register|eligib|interval)\b/i.test(lastUserTurnText) &&
    !/\b(stocks?|units?|blood\s*banks?|available|availability)\b/i.test(lastUserTurnText);

  const hasHistoryStockContext =
    !hasExplicitDirectoryWords &&
    !isEligibilityOrFaq &&
    !isAccountOrHowToFaq &&
    !isPureGreetingOrAck &&
    !isRecommendationOrRanking &&
    !hasCampWord &&
    !lastTurnWasCampOrGeneralFaq &&
    (/\b(stock|units?|availability|prbc|ffp|plasma|platelet|cryo|whole blood)\b/i.test(historyUserText) ||
      normalizeBloodGroup(historyUserText) !== null);

  // Location change follow-up only fires when the CURRENT query names a city/state/pincode
  const isStockFollowUpLocationChange =
    hasHistoryStockContext && Boolean(currentCity || currentState || currentPincode);

  const isStockFollowUpGroupOrComponent =
    hasHistoryStockContext && (currentBloodGroup !== null || currentComponent !== null);

  // Blood group refinement: when current query specifies a blood group with a location (from current or prior user turn)
  const isBloodGroupRefinement =
    currentBloodGroup !== null &&
    Boolean(city || state || pincode) &&
    !isEligibilityOrFaq &&
    !isAccountOrHowToFaq &&
    !hasCampWord;

  if (
    !isJailbreak &&
    !isEligibilityOrFaq &&
    !isAccountOrHowToFaq &&
    !isPureGreetingOrAck &&
    !isRecommendationOrRanking &&
    !hasCampWord &&
    (hasCurrentStockKeywords ||
      hasFollowUpStockRef ||
      isBloodGroupRefinement ||
      isStockFollowUpLocationChange ||
      isStockFollowUpGroupOrComponent) &&
    (bloodGroup ||
      component ||
      city ||
      state ||
      pincode ||
      qLower.includes("stock data") ||
      qLower.includes("stock information") ||
      qLower.includes("updated time"))
  ) {
    return {
      type: "stock",
      toolName: "blood_stock_query",
      toolArgs: {
        city: city || undefined,
        state: state || undefined,
        pincode: pincode || undefined,
        blood_group: bloodGroup || undefined,
        blood_groups: bloodGroups.length > 1 ? bloodGroups : undefined,
        component: component || undefined,
        limit: 10,
        _typo_corrected_from: cityTypoFrom,
      },
      extractedParams: {
        city: city || undefined,
        cityOriginal: cityTypoFrom,
        state: state || undefined,
        pincode: pincode || undefined,
        bloodGroup: bloodGroup || undefined,
        component: component || undefined,
      },
    };
  }

  // 3. Directory / Blood Bank Search intent:
  // Mentions blood bank, blood banks, hospitals, centers, finding facilities, or city/pincode without stock
  const hasFacilityNoun = /\b(blood\s*banks?|blood\s*centres?|blood\s*centers?|facilities|hospitals?|clinics?|centres?|centers?|banks?)\b/i.test(qLower);

  const hasDirectoryKeywords =
    !isEligibilityOrFaq &&
    !isAccountOrHowToFaq &&
    (qLower.includes("blood bank") ||
      qLower.includes("blood banks") ||
      qLower.includes("facilities") ||
      (hasFacilityNoun && Boolean(city || state || pincode)) ||
      qLower.includes("directory") ||
      qLower.includes("locate") ||
      qLower.includes("address") ||
      qLower.includes("phone number") ||
      qLower.includes("contact number") ||
      qLower.includes("contact details") ||
      (qLower.includes("hospital") &&
        (Boolean(city || state || pincode) ||
          /\b(near|find|search|show|list|address|phone|contact|directory|closest|nearest)\b/i.test(qLower))) ||
      (qLower.includes("how many") && (Boolean(city || state || pincode) || hasFacilityNoun)) ||
      (qLower.includes("list of") && (Boolean(city || state || pincode) || hasFacilityNoun)));

  const isFollowUpAddress =
    qLower.includes("show me its address") ||
    qLower.includes("what is its address") ||
    qLower.includes("contact number") ||
    qLower.includes("phone number");

  const isCitySearchFollowUp =
    Boolean(currentCity) &&
    (qLower.includes("find") ||
      qLower.includes("search") ||
      qLower.includes("show") ||
      qLower.includes("return to") ||
      qLower.includes("same in") ||
      qLower.includes("only those in") ||
      qLower.includes("only in") ||
      qLower.includes("near"));

  const hasHistoryDirectoryContext =
    historyUserText.toLowerCase().includes("blood bank") ||
    historyUserText.toLowerCase().includes("facilities");

  if (
    !isJailbreak &&
    !isCampRegistrationOrGuide &&
    !hasCampWord &&
    !isEligibilityOrFaq &&
    !isAccountOrHowToFaq &&
    !isPureGreetingOrAck &&
    !isRecommendationOrRanking &&
    (hasDirectoryKeywords ||
      isFollowUpAddress ||
      Boolean(currentPincode) ||
      isCitySearchFollowUp ||
      (Boolean(currentCity) && hasHistoryDirectoryContext))
  ) {
    return {
      type: "directory",
      toolName: "blood_bank_search",
      toolArgs: {
        city: city || undefined,
        state: state || undefined,
        pincode: pincode || undefined,
        limit: 10,
        _typo_corrected_from: cityTypoFrom,
      },
      extractedParams: {
        city: city || undefined,
        cityOriginal: cityTypoFrom,
        state: state || undefined,
        pincode: pincode || undefined,
      },
    };
  }

  // 4. Default: Static project knowledge, FAQs, rules, navigation
  return {
    type: "static_rag",
    extractedParams: {},
  };
}

/**
 * Returns true when the latest message clearly shifted away from blood-stock / patient-need context
 * into a standalone platform topic (camps, pledge, login/register, FAQ), so earlier patient blood details
 * are not forcefully injected into the reply.
 */
export function isTopicSwitchFromPatientBloodContext(query: string): boolean {
  const qLower = (query || "").toLowerCase();
  if (!qLower) return false;

  const hasPatientOrBloodContextSignal =
    Boolean(extractHospital(query)) ||
    Boolean(extractComponent(query)) ||
    Boolean(normalizeBloodGroup(query)) ||
    /\b(blood\s*banks?|stocks?|units?|available|availability|patients?|hospital|transfusion|crossmatch|compatib|urgent|emergency|recommend|summarize|summarise|checklist)\b/i.test(
      qLower,
    );

  if (hasPatientOrBloodContextSignal) return false;

  return /\b(camps?|drives?|pledge|certificate|how\s+(?:to|do\s+i|can\s+i)\s+(?:register|sign\s*up|login|log\s*in|pledge|donate)|what\s+is\s+(?:lifelink|life-?link|karishma)|who\s+are\s+you|who\s+is\s+karishma|what\s+can\s+you|privacy|cookie|eligib|interval)\b/i.test(
    qLower,
  );
}

/**
 * Formats live database query results into a structured prompt context for Gemini.
 */
function getRequestedBloodGroups(res: any): string[] {
  if (Array.isArray(res.bloodGroups) && res.bloodGroups.length > 0) {
    return res.bloodGroups;
  }
  const fromTotals = res.bloodGroupTotals ? Object.keys(res.bloodGroupTotals) : [];
  if (fromTotals.length > 0) return fromTotals;
  if (typeof res.bloodGroup === "string" && res.bloodGroup.trim()) {
    return res.bloodGroup.split(",").map((g: string) => g.trim()).filter(Boolean);
  }
  return [];
}

function formatFacilityStockUnits(f: any, requestedGroups: string[], boldGroupLabels: boolean): string {
  if (f.status === "zero_stock") {
    return boldGroupLabels ? "0 units" : "0 units reported in daily sync";
  }
  if (f.status !== "stock_reported") {
    return boldGroupLabels ? "Unreported" : "Stock data unmapped or unreported for this facility";
  }

  if (requestedGroups.length > 1 && f.byBloodGroup && Object.keys(f.byBloodGroup).length > 0) {
    const groupParts = requestedGroups.map((grp) => {
      const grpData = f.byBloodGroup[grp];
      const lbl = boldGroupLabels ? `**${grp}:**` : `${grp}:`;
      if (!grpData || grpData.total <= 0) {
        return `${lbl} 0 units`;
      }
      const compEntries = Object.entries(grpData.byComponent || {});
      const compText = compEntries.length > 0
        ? compEntries.map(([c, n]) => `${c}: ${n}`).join(", ")
        : `${grpData.total} units`;
      return `${lbl} ${compText}`;
    });
    return `${groupParts.join(" | ")} ${boldGroupLabels ? `*(Total: ${f.stockUnits})*` : `(Total: ${f.stockUnits})`}`;
  }

  const compEntries = f.byComponent ? Object.entries(f.byComponent) : [];
  if (compEntries.length > 0) {
    if (boldGroupLabels) {
      return `${compEntries.map(([k, v]) => `${k}: ${v}`).join(" | ")} *(Total: ${f.stockUnits})*`;
    }
    return `${f.stockUnits} units total (${compEntries.map(([c, n]) => `${c}: ${n}`).join(", ")})`;
  }
  return boldGroupLabels
    ? `${f.stockUnits} units *(Total: ${f.stockUnits})*`
    : `${f.stockUnits} units total${f.component ? ` (${f.component})` : ""}`;
}

export function formatLiveDataContext(toolResult: ToolDispatchResult): string {
  if (!toolResult.executed || !toolResult.data) {
    return `VERIFIED LIVE LIFELINK DATABASE CONTEXT:
Query Status: Database query not executed or encountered an issue.
Guidance: State clearly that live database records could not be retrieved at this time. Do NOT guess or invent live counts.`;
  }

  const { tool, data } = toolResult;

  if (tool === "blood_bank_search") {
    const res = data as any;
    if (res.count === 0) {
      return `VERIFIED LIVE LIFELINK DATABASE CONTEXT:
Tool: Blood Bank Directory
Total Matching Facilities: 0
Status: No blood banks found matching the requested criteria.
STRICT INSTRUCTION:
- State clearly that 0 matching blood banks were found in the official Life-Link database for this location.
- Suggest checking spelling, trying a nearby city, or opening [Blood Bank Directory](/directory) using that exact Markdown link (never display a raw slash path).
- Do NOT fabricate names or addresses of non-existent facilities.`;
    }

    const bankList = (res.banks || []).map((b: any, i: number) => {
      const parts = [
        `${i + 1}. **${b.name}**`,
        `   Address: ${b.address || "Address on file"}, ${b.city || ""}, ${b.state || ""} ${b.pincode || ""}`.trim(),
        b.phone ? `   Contact: ${b.phone}` : `   Contact: Not available in record`,
      ];
      return parts.join("\n");
    }).join("\n\n");

    const totalMatching = res.totalMatching || (res.banks ? res.banks.length : 0);
    const displayedCount = res.count || (res.banks ? res.banks.length : 0);
    const typoFrom = (toolResult.args as any)?._typo_corrected_from;
    const typoNote = typoFrom
      ? `\n- AUTO-CORRECTION NOTE: The user typed '${typoFrom}', which was automatically recognized and corrected to '${res.city || (toolResult.args as any)?.city}'. Explicitly state in your opening line: "Here are verified blood banks in **${res.city || (toolResult.args as any)?.city}** (auto-corrected from '${typoFrom}'):".`
      : "";

    return `VERIFIED LIVE LIFELINK DATABASE CONTEXT:
Tool: Blood Bank Directory
Total Matching Registered Facilities in Database: ${totalMatching}
Facilities Retrieved & Displayed Below: ${displayedCount}

Facility Details:
${bankList}

MANDATORY INSTRUCTIONS FOR ANSWERING:${typoNote}
- Answer with complete honesty regarding result counts:
  "Here are verified blood banks in ${res.city || "this location"} registered on Life-Link (showing ${displayedCount} of ${totalMatching} total matching facilities):"
- Never say "found ${totalMatching} total facilities" without explicitly stating that ${displayedCount} are displayed below.
- List all ${displayedCount} facilities numbered 1 to ${displayedCount}.
- Under NO circumstances leave an empty numbered list item or trailing number (e.g., never output an empty "7." or empty bullet). Every listed facility must be fully written with Name, Address, and Contact.
- Remind the user that all ${totalMatching} facilities can be explored in the interactive [Blood Bank Directory](/directory) (use that Markdown link; never show raw slash text).`;
  }

  if (tool === "provenance_verified") {
    const prov = data as ProvenancePayload;
    const facilitySummary = (prov.facilities || [])
      .map((f, i) => `${i + 1}. **${f.name}**: ${f.units} units ${f.byComponent ? `(${Object.entries(f.byComponent).map(([c, n]) => `${c}: ${n}`).join(", ")})` : ""}`)
      .join("\n");

    return `VERIFIED DATABASE PROVENANCE RECORD (OFFICIAL DAILY SYNC):
Status: Cryptographically verified database execution evidence present.
Original Tool Executed: ${prov.tool}
Query Target: Location "${prov.args.city || "All"}", Blood Group "${prov.args.blood_group || "All"}", Component "${prov.args.component || "All components"}"
Execution Timestamp: ${new Date(prov.timestamp).toISOString()}
Verified Facilities on Record (${prov.facilities.length}):
${facilitySummary}
Total Units Across Checked Facilities: ${prov.totalUnits}

MANDATORY PROVENANCE INSTRUCTIONS:
- Explicitly confirm to the user that the blood bank names, component breakdowns, and stock numbers shown above were retrieved directly from Life-Link's daily database synchronization (synced from National Blood Registry records at 03:30 AM IST).
- Reaffirm the exact verified numbers and facilities listed above.
- Remind the user that daily sync numbers represent a morning snapshot and fluctuate rapidly; physical availability must always be confirmed by calling the facility before dispatched travel.
- Do NOT state that 0 units or 0 facilities were found, as the verified execution record above proves these genuine database results.`;
  }

  if (tool === "provenance_unverified") {
    return `UNVERIFIED PROVENANCE AUDIT WARNING:
Status: No cryptographically verified database execution evidence is on record for this conversation thread.

MANDATORY UNVERIFIED PROVENANCE INSTRUCTIONS:
- The user is asking whether previous numbers or facility names came from the Life-Link database.
- Explicitly disclose to the user that trusted database execution evidence for those figures is NOT on record for this conversation session.
- Do NOT confirm or validate unverified figures as authentic database results.
- Direct the user to run a fresh search or check the [Blood Bank Directory](/directory) (using that exact Markdown link) for verified current inventory records.`;
  }

  if (tool === "blood_stock_query") {
    const res = data as any;
    if (res.totalFacilitiesFound === 0) {
      return `VERIFIED LIFELINK DATABASE CONTEXT (DAILY SYNC AT 03:30 AM IST):
Tool: Daily-Synchronized Blood Stock
Location: ${res.location}
Requested Blood Group: ${res.bloodGroup || "All groups"}
Requested Component: ${res.component || "All components"}
Total Facilities Found in Area: 0
Total Units Available: 0

STRICT INSTRUCTION:
- Inform the user that no blood bank facilities were found matching that location in Life-Link's records.
- Advise them to verify the city name or browse [Blood Bank Directory](/directory) (using that Markdown link).`;
    }

    const ct = res.componentTotals as Record<string, number> | undefined;
    const sumComp = (keys: string[]) =>
      ct
        ? keys.reduce((s, k) => s + (ct[k] || 0), 0)
        : (res.facilityStock || []).reduce(
            (acc: number, f: any) =>
              acc + keys.reduce((s, k) => s + (f.byComponent?.[k] || 0), 0),
            0
          );

    const prbcUnits = sumComp(["Packed Red Blood Cells"]);
    const ffpUnits = sumComp(["Fresh Frozen Plasma", "Plasma"]);
    const plateletUnits = sumComp([
      "Single Donor Platelets",
      "Random Donor Platelets",
      "Platelet Concentrate",
    ]);
    const cryoUnits = sumComp(["Cryoprecipitate"]);
    const wholeBloodUnits = sumComp(["Whole Blood"]);

    const requestedGroups = getRequestedBloodGroups(res);
    const isMultiGroup = requestedGroups.length > 1;
    const bgt = (res.bloodGroupTotals || {}) as Record<string, number>;

    const facilityDetails = (res.facilityStock || []).slice(0, 10).map((f: any, i: number) => {
      const statusDesc = formatFacilityStockUnits(f, requestedGroups, false);

      return `${i + 1}. **${f.bankName}** (${f.city})
   - Available Units: ${statusDesc}
   - Phone: ${f.phone || "Not listed in directory"}`;
    }).join("\n\n");

    const totalLocFacilities = res.totalFacilitiesInLocation || res.totalFacilitiesFound;
    const checkedCount = res.checkedFacilitiesCount || (res.facilityStock || []).length;
    const displayedCount = res.displayedFacilitiesCount || (res.facilityStock || []).length;

    const multiGroupHeader = isMultiGroup
      ? `\nBlood Group Totals Across ${checkedCount} Checked Facilities:\n${requestedGroups
          .map((g) => `- ${formatBloodGroupName(g) || g}: ${bgt[g] || 0} units`)
          .join("\n")}`
      : "";
    const multiGroupInstruction = isMultiGroup
      ? `\n- MULTI-BLOOD-GROUP SEPARATION: The user requested multiple distinct blood groups (${requestedGroups.join(", ")}). ALWAYS present each blood group's stock separately per facility (never merge counts across different blood groups), and explicitly show "0 units" if one requested group has 0 units at a facility.`
      : "";

    const componentHeader = res.component
      ? `Requested Component: ${res.component} (Units strictly reflect this component)${multiGroupHeader}`
      : `Requested Component: Unspecified / General Blood${multiGroupHeader}
Component-Wise Available Inventory Across ${checkedCount} Checked Facilities:
- Packed Red Blood Cells (PRBC): ${prbcUnits} units
- Fresh Frozen Plasma / Plasma (FFP): ${ffpUnits} units
- Platelets (Concentrate / SDP / RDP): ${plateletUnits} units
- Whole Blood: ${wholeBloodUnits} units
- Cryoprecipitate: ${cryoUnits} units
Gross Total Across All Distinct Components: ${res.totalUnitsAvailable} units`;

    const typoFrom = (toolResult.args as any)?._typo_corrected_from;
    const typoInstruction = typoFrom
      ? `\n- AUTO-CORRECTION DISCLOSURE: The user typed '${typoFrom}', which was automatically recognized and corrected to '${res.location || (toolResult.args as any)?.city}'. Explicitly mention this in your opening line: "Showing available blood stock in **${res.location || (toolResult.args as any)?.city}** (auto-corrected from '${typoFrom}'):".`
      : "";

    return `VERIFIED LIFELINK DATABASE CONTEXT (DAILY SYNC AT 03:30 AM IST):
Tool: Daily-Synchronized Blood Stock Query (Refreshed 03:30 AM IST)
Location: ${res.location}
Blood Group Filter: ${res.bloodGroup || "All groups"}
${componentHeader}
Total Facilities in Location: ${totalLocFacilities} (Checked ${checkedCount}; Displaying Top ${displayedCount} Sorted by Highest Available Stock)
Facilities Reporting Mapped Stock: ${res.mappedFacilitiesCount}
Facilities Unmapped or Unreported: ${res.unmappedFacilitiesCount}

Facility Breakdown:
${facilityDetails}

MANDATORY CLINICAL SAFETY, FORMATTING & HONESTY INSTRUCTIONS:${typoInstruction}${multiGroupInstruction}
- Blood components (Packed Red Blood Cells, Fresh Frozen Plasma, Platelets, Whole Blood, Cryoprecipitate) have distinct clinical indications and are NEVER medically interchangeable.
- Under NO circumstances present the gross sum across distinct components as interchangeable transfusion units.
- Do NOT assume or state that Packed Red Blood Cells (PRBC) is the primary or required component when the user asks generically for "blood" without naming a component.
- When the requested component is unspecified or ambiguous:
  1. Clearly label the available quantities separated by component.
  2. Explicitly ask the user to clarify which specific blood component the attending hospital physician has ordered (e.g. Packed Red Blood Cells, Fresh Frozen Plasma, or Platelets).
  3. State clearly that the patient's treating medical team determines the clinically appropriate component and dosage based on official requisition and laboratory crossmatching.
- Quote exact numbers from above. Never invent, round up, or guess stock counts.
- ${(res.totalUnitsAvailable || 0) === 0 ? "Never state or imply that stock is available when the database reports 0 units." : "Clearly note when individual facilities report 0 units vs unmapped inventory."}
- Clearly distinguish facilities with confirmed 0 units from facilities whose stock is unmapped or unreported.
- RESPONSE FORMATTING RULES (CRITICAL FOR UI):
  * Separate every ### heading and numbered list with a blank line before AND after it.
  * Preserve each numbered facility entry in this exact structure:
    1. **Facility Name** (City)
       - Available Units: <exact summary from above>
       - Phone: <exact phone from above>
  * Keep bullet keys simple ("- Available Units:" and "- Phone:") and do NOT drop zero-unit facilities or phone numbers.
- PARTIAL LIST DISCLOSURE: Mention ONCE that top ${displayedCount} facilities (ranked by available stock) are shown out of ${totalLocFacilities} total facilities registered in ${res.location}, and link directly to the [Blood Bank Directory](/directory) to filter all ${totalLocFacilities} facilities (never display a raw slash path).
- MANDATORY DISCLAIMER: Remind the user that blood stock is synchronized daily at 03:30 AM IST and fluctuates continuously; they must call the facility before traveling. Never describe directory stock as "real-time".`;
  }

  if (tool === "blood_camps_list") {
    const res = data as any;
    if (res.count === 0) {
      return `VERIFIED LIVE LIFELINK DATABASE CONTEXT:
Tool: Blood Donation Camps
Total Upcoming Verified Camps: 0

STRICT INSTRUCTION:
- State clearly that there are currently no verified upcoming blood donation camps scheduled in the official Life-Link database for this location.
- Suggest checking back soon or visiting the [Blood Donation Camps](/blood-camps) schedule (use that exact Markdown link).`;
    }

    const campsList = (res.camps || []).map((c: any, i: number) => {
      return `${i + 1}. **${c.name}**
   Organizer: ${c.organization_name || "Life-Link Community Partner"}
   Date: ${c.date} | Time: ${c.start_time || "Morning"} - ${c.end_time || "Evening"}
   Address: ${c.address || ""}, ${c.city || ""}
   ${c.contact_phone ? `Contact: ${c.contact_name || "Organizer"} (${c.contact_phone})` : ""}`.trim();
    }).join("\n\n");

    return `VERIFIED LIVE LIFELINK DATABASE CONTEXT:
Tool: Blood Donation Camps
Total Upcoming Verified Camps: ${res.count}

Camps Schedule:
${campsList}

STRICT INSTRUCTION:
- Present the upcoming camp dates, locations, and organizer contacts accurately.
- Mention that voluntary donors can register or view more details on the [Blood Donation Camps](/blood-camps) page (use that Markdown link; never show a raw slash URL).`;
  }

  return "";
}

/**
 * Deterministic safety-compliant formatter for verified DB tool results when all upstream
 * LLM providers temporarily fail or hit rate limits, ensuring real inventory/directory/camp
 * records are never dropped or hidden from urgent users.
 */
export function formatDirectVerifiedToolResponse(toolResult: ToolDispatchResult): string | null {
  if (!toolResult?.executed || !toolResult.data) return null;
  const { tool, data } = toolResult;

  if (tool === "blood_stock_query") {
    const res = data as any;
    const bgLabel = formatBloodGroupName(res.bloodGroup) || "requested blood";
    const locLabel = res.location || "matching Life-Link facilities";

    if (res.totalFacilitiesFound === 0) {
      return `No registered blood bank facilities matching **${locLabel}** were found in Life-Link's daily-synchronized database records (refreshed daily at 03:30 AM IST).\n\nPlease verify the city or pincode spelling, try a nearby city, or search the interactive [Blood Bank Directory](/directory).`;
    }

    const ct = res.componentTotals as Record<string, number> | undefined;
    const sumComp = (keys: string[]) =>
      ct
        ? keys.reduce((s, k) => s + (ct[k] || 0), 0)
        : (res.facilityStock || []).reduce(
            (acc: number, f: any) => acc + keys.reduce((s, k) => s + (f.byComponent?.[k] || 0), 0),
            0
          );

    const prbcUnits = sumComp(["Packed Red Blood Cells"]);
    const ffpUnits = sumComp(["Fresh Frozen Plasma", "Plasma"]);
    const plateletUnits = sumComp([
      "Single Donor Platelets",
      "Random Donor Platelets",
      "Platelet Concentrate",
    ]);
    const cryoUnits = sumComp(["Cryoprecipitate"]);
    const wholeBloodUnits = sumComp(["Whole Blood"]);

    const totalLocFacilities = res.totalFacilitiesInLocation || res.totalFacilitiesFound;
    const displayedCount = res.displayedFacilitiesCount || (res.facilityStock || []).length;

    const clinicalBanner = `### ⚠️ Important Clinical Safety Note\nBlood components (Packed Red Blood Cells, Fresh Frozen Plasma, Platelets, Whole Blood, Cryoprecipitate) have distinct clinical uses and are **never medically interchangeable**. Please confirm with your hospital's attending physician and official requisition form which specific component is ordered based on laboratory crossmatching.`;

    const requestedGroups = getRequestedBloodGroups(res);
    const bgt = (res.bloodGroupTotals || {}) as Record<string, number>;

    const overviewLines = [
      `### Overview of ${bgLabel} Stock across Displayed Facilities (${locLabel})`,
    ];
    if (requestedGroups.length > 1) {
      for (const grp of requestedGroups) {
        overviewLines.push(`- **${formatBloodGroupName(grp) || grp} Total:** ${bgt[grp] || 0} units across checked facilities`);
      }
    }
    overviewLines.push(
      `- **Packed Red Blood Cells (PRBC):** ${prbcUnits} units`,
      `- **Fresh Frozen Plasma (FFP):** ${ffpUnits} units`,
      `- **Platelets (RDP / SDP / Concentrate):** ${plateletUnits} units`,
    );
    if (wholeBloodUnits > 0) {
      overviewLines.push(`- **Whole Blood:** ${wholeBloodUnits} units`);
    }
    overviewLines.push(`- **Cryoprecipitate:** ${cryoUnits} units`);
    overviewLines.push(
      `*Note: Showing the top **${displayedCount}** reporting facilities out of **${totalLocFacilities}** total registered facilities in ${locLabel}. Explore all ${totalLocFacilities} facilities in the [Blood Bank Directory](/directory).*`
    );

    const facilityEntries = (res.facilityStock || []).slice(0, 10).map((f: any, idx: number) => {
      const availLine = formatFacilityStockUnits(f, requestedGroups, true);

      const cityTag = f.city ? ` (${f.city})` : "";
      const phoneStr = f.phone || "Not listed";
      const addrLine = f.address ? `\n- **Address:** ${f.address}` : "";
      return `${idx + 1}. **${f.bankName}**${cityTag}\n- **Available Units:** ${availLine}\n- **Phone:** ${phoneStr}${addrLine}`;
    });

    const zeroUnitsBanner = (res.totalUnitsAvailable || 0) === 0
      ? `\n\n> **No Positive Units Reported (0 units available):** None of the checked facilities currently report positive ${res.bloodGroup || "matching blood"} stock in today's daily sync. Please call nearby blood banks directly or submit an emergency request in the [Requester Dashboard](/dashboard/requester).`
      : "";

    const footer = `---\n*Important: Inventory is synchronized daily at 03:30 AM IST from National Blood Registry records and fluctuates continuously. Always call the blood bank directly before traveling to verify physical refrigerator availability. You can also post an emergency donor alert in the [Requester Dashboard](/dashboard/requester).*`;

    const typoFrom = (toolResult.args as any)?._typo_corrected_from;
    const typoSuffix = typoFrom ? ` *(auto-corrected from "${typoFrom}")*` : "";
    return [
      `Here are the latest daily-synchronized stock records for **${bgLabel}** in **${locLabel}**${typoSuffix} (synced daily at 03:30 AM IST from National Blood Registry records):`,
      clinicalBanner,
      overviewLines.join("\n") + zeroUnitsBanner,
      `### Top Reporting Blood Banks in ${locLabel}`,
      facilityEntries.join("\n\n"),
      footer,
    ].join("\n\n");
  }

  if (tool === "blood_bank_search") {
    const res = data as any;
    if (res.error && res.error.includes("Location required")) {
      return `To find blood banks or donation camps near you, please allow browser location access, or tell me your city or pincode (for example: **"blood banks in Delhi"** or **"110019"**).`;
    }
    if (!res.count) {
      return `No matching blood bank facilities were found in the Life-Link directory. Please verify the spelling or browse all facilities in the [Blood Bank Directory](/directory).`;
    }
    const items = (res.banks || []).slice(0, 10).map((b: any, i: number) => {
      const loc = [b.city, b.state].filter(Boolean).join(", ");
      const cityTag = b.city ? ` (${b.city})` : "";
      return `${i + 1}. **${b.name}**${cityTag}\n- **Phone:** ${b.phone || "Not listed"}\n- **Address:** ${b.address || loc || "Not listed"}`;
    });
    return [
      `Here are verified blood bank facilities from the Life-Link directory (**${res.totalMatching || res.count}** total matching facilities; showing top ${items.length}):`,
      items.join("\n\n"),
      `*(Explore all facilities and daily-synchronized stock details in the [Blood Bank Directory](/directory). Always call ahead before traveling.)*`,
    ].join("\n\n");
  }

  if (tool === "blood_camps_list") {
    const res = data as any;
    if (!res.count) {
      return `There are currently **0** upcoming verified blood donation camps listed for this query. Check the full schedule on [Blood Donation Camps](/blood-camps).`;
    }
    const items = (res.camps || []).slice(0, 10).map((c: any, i: number) => {
      const phone = c.contact_phone ? `\n- **Phone:** ${c.contact_phone}` : "";
      return `${i + 1}. **${c.name}** (${c.city || "Location TBA"})\n- **Date:** ${c.date} (${c.start_time || "Morning"} - ${c.end_time || "Evening"})\n- **Address:** ${c.address || c.city || "See Blood Donation Camps"}${phone}`;
    });
    return [
      `Here are **${res.count}** upcoming verified blood donation camps:`,
      items.join("\n\n"),
      `Visit [Blood Donation Camps](/blood-camps) to view full details or register as a voluntary donor.`,
    ].join("\n\n");
  }

  return null;
}

/**
 * Verifies an LLM response actually reflects verified live DB records when a DB tool executed,
 * catching hallucinated clarifications or omitted facility results from weaker fallback models.
 */
export function isResponseGroundedInToolResult(
  text: string,
  toolResult?: ToolDispatchResult | null,
): boolean {
  if (!toolResult?.executed || !toolResult.data) return true;
  const trimmed = (text || "").trim();
  if (!trimmed) return false;

  if (
    /(?:please\s+(?:provide|share|specify)\s+the\s+exact\s+(?:facility|hospital|blood\s*bank)\s+name|from\s+the\s+(?:session|conversation)\s+context|do\s+not\s+have\s+access\s+to\s+(?:live|the\s+database)|cannot\s+access\s+(?:live|real[- ]?time)\s+(?:inventory|database)|no\s+information\s+provided)/i.test(
      trimmed,
    )
  ) {
    return false;
  }

  const data = toolResult.data as any;
  let primaryNames: string[] = [];
  if (toolResult.tool === "blood_stock_query" && Array.isArray(data.facilityStock) && data.facilityStock.length > 0) {
    primaryNames = data.facilityStock.slice(0, 3).map((f: any) => String(f?.bankName || "")).filter(Boolean);
  } else if (toolResult.tool === "blood_bank_search" && Array.isArray(data.banks) && data.banks.length > 0) {
    primaryNames = data.banks.slice(0, 3).map((b: any) => String(b?.name || "")).filter(Boolean);
  } else if (toolResult.tool === "blood_camps_list" && Array.isArray(data.camps) && data.camps.length > 0) {
    primaryNames = data.camps.slice(0, 3).map((c: any) => String(c?.name || "")).filter(Boolean);
  } else {
    return true;
  }

  if (primaryNames.length === 0) return true;

  const lowerText = trimmed.toLowerCase();
  const stopWords = new Set([
    "blood", "bank", "centre", "center", "hospital", "medical", "trust",
    "foundation", "institute", "memorial", "clinic", "charitable", "general",
    "government", "district", "society", "india", "pune", "mumbai", "delhi",
    "bangalore", "bengaluru", "camp", "donation", "drive",
  ]);

  const mentionsTopItem = primaryNames.some((name) => {
    const clean = name.toLowerCase().replace(/[^a-z0-9\s]/g, " ");
    const tokens = clean.split(/\s+/).filter((t) => t.length >= 4 && !stopWords.has(t));
    const checkTokens = tokens.length > 0 ? tokens : clean.split(/\s+/).filter((t) => t.length >= 4);
    return checkTokens.some((tok) => lowerText.includes(tok));
  });

  if (!mentionsTopItem) return false;
  if (toolResult.tool === "blood_stock_query" && !/\d/.test(trimmed)) return false;

  return true;
}

/**
 * Deterministic verified fallback response for static Knowledge Base / Platform FAQs
 * when upstream LLM providers are temporarily rate-limited or unavailable.
 */
export function formatStaticKnowledgeFallbackResponse(
  query: string,
  ragResult?: { isSufficient?: boolean; chunks?: Array<{ chunk_text?: string; metadata?: any }> } | null,
): string | null {
  const q = (query || "").trim();
  const qLower = q.toLowerCase();
  if (!qLower) return null;

  // 1. Out-of-scope or unrelated prompts should still fail gracefully / decline
  const hasDomainSignal =
    /\b(lifelink|blood|donat(?:e|ion|or|ors|ing)|plasma|platelet|platelets|prbc|ffp|cryo|hemoglobin|hb|eligib|age|weight|interval|days|weeks|months|between|gap|wait|cool(?:ing)?|pledge|certificate|directory|bank|hospital|camp|camps|organizer|requester|dashboard|login|register|signup|sign\s*up|account|privacy|stock|unit|units|registry|karishma|volunteer|urgent|emergency|transfusion|crossmatch)\b/i.test(
      qLower,
    );

  if (!hasDomainSignal && !ragResult?.isSufficient) {
    return null;
  }

  // 2. Pledge & Digital Certificate FAQ
  if (/\b(pledge|certificate|pledge\s+wall|swear|oath)\b/i.test(qLower)) {
    return [
      `### How to Take the LifeLink Blood Donation Pledge & Download Your Certificate`,
      `You can commit to voluntary blood donation and generate an official verifiable LifeLink Pledge Certificate in a few steps:`,
      `1. **Open the Pledge Page:** Visit the [Blood Donation Pledge](/pledge) page on LifeLink.\n2. **Submit Your Pledge:** Enter your name, blood group (if known), and location/details in the pledge form.\n3. **Receive Your Certificate:** Once submitted, LifeLink generates a unique downloadable digital certificate with a shareable verification link.`,
      `If you are also ready to donate in person, you can browse upcoming drives on [Blood Donation Camps](/blood-camps) or create a donor profile on the [Registration page](/register).`,
    ].join("\n\n");
  }

  // 2b. Blood Donation Camp Registration & Organizing FAQ
  if (
    /\b(camps?|drives?)\b/i.test(qLower) &&
    /\b(how\s+(?:to|do\s+i|can\s+i)|steps?|guide|register|join|attend|sign\s*up|participate|book|organize|organizing|host|arrange|process|procedure)\b/i.test(
      qLower,
    )
  ) {
    const isOrganizeCamp = /\b(organize|organizing|host|arrange)\b/i.test(qLower);
    if (isOrganizeCamp) {
      return [
        `### How to Organize a Blood Donation Camp on LifeLink`,
        `1. **Create a Camp Organizer Account:** Register directly as a **Camp Organizer** on the [Registration page](/register) and verify your email.\n2. **Create Your Camp Listing:** Once signed in as an organizer, open your [Organizer Dashboard](/dashboard/organizer) to submit your camp details, venue, date, and target capacity.\n3. **Admin Verification & Publish:** Submitted camps are reviewed and verified by an Admin before appearing publicly on [Blood Donation Camps](/blood-camps), where donors and requesters can register directly while you track registrations from your [Organizer Dashboard](/dashboard/organizer).`,
      ].join("\n\n");
    }

    return [
      `### How to Register for a Blood Donation Camp on LifeLink`,
      `1. **Open Blood Donation Camps:** Visit [Blood Donation Camps](/blood-camps) and filter by city, state, or keyword to find an upcoming drive.\n2. **Sign In or Create an Account:** Use [Sign In](/login) (or create a free **donor** or **requester** account on the [Registration page](/register) — only donor and requester accounts can register to attend camps).\n3. **Select a Camp & Register:** Open a camp card using **Register →**, review the venue and schedule details, and click **Register for Camp**.\n4. **Track Your Registration:** Your status updates to **You are registered for this camp** (\`Registered ✓\`), and your dashboard ([Donor Dashboard](/dashboard/donor) or [Requester Dashboard](/dashboard/requester)) stays up to date.`,
    ].join("\n\n");
  }

  // 3. Donation Interval / Gap Between Blood Donations FAQ
  if (
    /\b(days|weeks|months|often|frequent|frequency|gap|interval|between|again|next\s+donation|cool(?:ing)?\s*off|wait)\b/i.test(
      qLower,
    ) &&
    /\b(blood|donat(?:e|ion|ing)|platelet|platelets|plasma)\b/i.test(qLower)
  ) {
    const ragNotes = (ragResult?.chunks || [])
      .map((c) => (c?.chunk_text || "").trim())
      .filter((t) => t.length > 0 && /\b(56|90|day|week|month|interval|platelet|plasma|eligibility)\b/i.test(t))
      .slice(0, 2);

    const lines = [
      `### Recommended Interval Between Blood Donations`,
      `- **Whole Blood Donation:** The standard minimum medical interval is **56 days (8 weeks)**, and under **NBTC India guidelines** it is commonly **90 days (3 months)** between whole blood donations for healthy adults (typically every 3 months for men and 3–4 months for women, subject to screening).\n- **Platelet (Apheresis / SDP) Donation:** Platelets replenish much faster and can typically be donated at shorter intervals (as early as **7–14 days** apart, subject to blood center medical clearance).\n- **Plasma Donation:** Can generally be donated more frequently according to physician/blood center screening standards.`,
      `### Key Donor Eligibility Baseline`,
      `- **Age:** 18–65 years\n- **Weight:** At least **45 kg** (50 kg for apheresis platelets)\n- **Hemoglobin:** At least **12.5 g/dL**\n- **Health Status:** Free of active infection, fever, recent tattoos/piercings (within 6 months), or recent major surgery; final fitness is confirmed during pre-donation screening at the blood centre.`,
    ];

    if (ragNotes.length > 0) {
      lines.push(`**Platform Reference:** ${ragNotes[0].slice(0, 420)}`);
    }

    lines.push(
      `Find verified donation drives on [Blood Donation Camps](/blood-camps) or register as a voluntary donor on the [Registration page](/register).`,
    );
    return lines.join("\n\n");
  }

  // 4. Platform Overview / Donor Eligibility FAQ
  if (
    /\b(what\s+is\s+lifelink|about\s+lifelink|eligib|who\s+can\s+donate|requirements?\s+to\s+donate|criteria|can\s+i\s+donate|how\s+does\s+lifelink\s+work)\b/i.test(
      qLower,
    )
  ) {
    return [
      `### About LifeLink & Voluntary Blood Donation Eligibility`,
      `**LifeLink** is a live blood availability directory and emergency coordination platform connecting patients, hospitals, voluntary blood donors, and camp organizers across India with daily-synchronized National Blood Registry blood bank records and verified stock updates.`,
      `### Who Can Donate Blood? (Standard Eligibility Criteria)`,
      `- **Age:** 18–65 years\n- **Weight:** Minimum **45 kg** for whole blood (50 kg for apheresis platelets)\n- **Hemoglobin:** Minimum **12.5 g/dL**\n- **Donation Interval:** At least **56 days (8 weeks)** — and typically **90 days (3 months)** — since your last whole blood donation\n- **General Health:** Good general health on donation day with normal vital signs and no active infections, recent tattoos/piercings within 6 months, or recent major surgery (final clearance is given by the blood centre medical officer).`,
      `### Explore LifeLink`,
      `- Browse live blood banks & component stock: [Blood Bank Directory](/directory)\n- Find upcoming donation drives: [Blood Donation Camps](/blood-camps)\n- Take the digital donor pledge: [Blood Donation Pledge](/pledge)\n- Create a donor or requester account: [Registration page](/register)`,
    ].join("\n\n");
  }

  // 5. Direct Navigation / Route Queries
  if (/\b(directory|find\s+blood|search\s+bank|camp|camps|register|login|sign\s*in|dashboard|privacy)\b/i.test(qLower)) {
    return [
      `### LifeLink Platform Navigation`,
      `- [Blood Bank Directory](/directory) — filter by state, district, city, blood group, and component stock\n- [Blood Donation Camps](/blood-camps) — browse upcoming drives and register to attend\n- [Blood Donation Pledge](/pledge) — sign the voluntary pledge and generate a certificate\n- [Registration page](/register) — create a donor or requester account\n- [Sign In](/login) — log in to your existing account\n- [Requester Dashboard](/dashboard/requester) — create emergency blood requests\n- [Donor Dashboard](/dashboard/donor) — view your donor profile and registrations\n- [Organizer Dashboard](/dashboard/organizer) — manage blood donation camps (for verified organizers)`,
    ].join("\n\n");
  }

  // 6. Generic verified RAG chunk presentation if retrieval matched relevant chunks
  const validChunks = (ragResult?.chunks || [])
    .map((c) => (c?.chunk_text || "").trim())
    .filter((t) => t.length > 0);

  if (validChunks.length > 0) {
    return [
      `### Verified LifeLink Knowledge Base Information`,
      ...validChunks.slice(0, 2).map((chunk) => chunk.slice(0, 800)),
      `Explore live blood stock in the [Blood Bank Directory](/directory), upcoming drives on [Blood Donation Camps](/blood-camps), or take the [Blood Donation Pledge](/pledge).`,
    ].join("\n\n");
  }

  return null;
}
