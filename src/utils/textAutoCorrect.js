// Comprehensive common typo dictionary and Levenshtein distance corrector for English and medical donation terms

const COMMON_CORRECTIONS = {
  // Common general typos
  "teh": "the",
  "adn": "and",
  "adress": "address",
  "addres": "address",
  "adrees": "address",
  "locatoin": "location",
  "loaction": "location",
  "hosptial": "hospital",
  "hospitel": "hospital",
  "hsopital": "hospital",
  "clinc": "clinic",
  "cliniq": "clinic",
  "centre": "centre",
  "center": "center",
  "centr": "center",
  "donatoin": "donation",
  "dontion": "donation",
  "dontaion": "donation",
  "volunter": "volunteer",
  "voluntere": "volunteer",
  "volenteer": "volunteer",
  "orginization": "organization",
  "organisatoin": "organization",
  "organazation": "organization",
  "organisaton": "organization",
  "oraganization": "organization",
  "oraganisation": "organisation",
  "comunity": "community",
  "communit": "community",
  "socity": "society",
  "socitey": "society",
  "colledge": "college",
  "colleage": "college",
  "univercity": "university",
  "universty": "university",
  "schol": "school",
  "shcool": "school",
  "medicel": "medical",
  "medicle": "medical",
  "colony": "colony",
  "nagar": "nagar",
  "road": "road",
  "street": "street",
  "stret": "street",
  "appartment": "apartment",
  "apartmnt": "apartment",
  "ground": "ground",
  "gruond": "ground",
  "bhavan": "bhavan",
  "bhawan": "bhawan",
  "auditoriam": "auditorium",
  "auditorum": "auditorium",
  "sabha": "sabha",
  "mandir": "mandir",
  "masjid": "masjid",
  "gurudwara": "gurudwara",
  "church": "church",
  "chruch": "church",
  "trust": "trust",
  "trst": "trust",
  "fowndation": "foundation",
  "foundatoin": "foundation",
  "redcross": "Red Cross",
  "redcros": "Red Cross",
  "rotry": "Rotary",
  "rotery": "Rotary",
  "lions": "Lions",
  "club": "Club",
  "clb": "Club",
  "camp": "Camp",
  "cmp": "Camp",
  "drve": "Drive",
  "driv": "Drive",
  "mahabharat": "Mahabharat",
  "mumbai": "Mumbai",
  "pune": "Pune",
  "delhi": "Delhi",
  "bangalore": "Bangalore",
  "bengaluru": "Bengaluru",
  "hyderabad": "Hyderabad",
  "chennai": "Chennai",
  "kolkata": "Kolkata",
  "ahmedabad": "Ahmedabad",
  "jaipur": "Jaipur",
  "nagpur": "Nagpur",
};

// Edit distance helper (Levenshtein Distance)
function levenshteinDistance(s1, s2) {
  const m = s1.length;
  const n = s2.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (s1[i - 1] === s2[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

const TARGET_DICTIONARY = [
  "Blood", "Donation", "Camp", "Drive", "Hospital", "Clinic", "Center", "Centre",
  "Foundation", "Trust", "Society", "Rotary", "Lions", "Club", "College", "School",
  "University", "Medical", "Care", "Health", "Community", "Voluntary", "Memorial",
  "Auditorium", "Hall", "Campus", "Bhavan", "Bhawan", "Marg", "Road", "Street",
  "Apartment", "Residency", "Complex", "Enclave", "Sector", "Nagar", "Square",
  "Plaza", "Ground", "Station", "Pune", "Mumbai", "Delhi", "Bangalore", "Bengaluru",
  "Chennai", "Kolkata", "Hyderabad", "Ahmedabad", "Jaipur", "Surat", "Lucknow", "Nagpur"
];

/**
 * Autocorrects a word if it ends before the cursor when space or punctuation is entered.
 * Returns { newText, newCursorPos } or null if no correction was needed.
 */
export function handleSpaceAutoCorrect(text, cursorPos) {
  if (!text || cursorPos <= 0) return null;

  // Find the word immediately preceding the cursor (excluding the space that was just typed)
  const left = text.slice(0, cursorPos);
  const right = text.slice(cursorPos);

  // Match the word directly before the trailing space or whitespace
  const match = left.match(/([A-Za-z]+)(\s+)$/);
  if (!match) return null;

  const rawWord = match[1];
  const trailingSpace = match[2];
  const wordStartPos = left.length - match[0].length;

  const correctedWord = autoCorrectText(rawWord);
  if (correctedWord === rawWord) return null;

  const newLeft = text.slice(0, wordStartPos) + correctedWord + trailingSpace;
  const newText = newLeft + right;
  const newCursorPos = newLeft.length;

  return { newText, newCursorPos };
}
export function autoCorrectText(text) {
  if (!text || typeof text !== "string") return text;

  // Split tokens while preserving whitespace and punctuation
  return text.replace(/([A-Za-z]+)/g, (word) => {
    const lower = word.toLowerCase();

    // 1. Exact typo mapping
    if (COMMON_CORRECTIONS[lower]) {
      const match = COMMON_CORRECTIONS[lower];
      if (word[0] === word[0].toUpperCase()) {
        return match.charAt(0).toUpperCase() + match.slice(1);
      }
      return match;
    }

    // 2. Fuzzy Levenshtein match for words >= 4 characters
    if (lower.length >= 4) {
      for (const target of TARGET_DICTIONARY) {
        const targetLower = target.toLowerCase();
        // Skip identical
        if (targetLower === lower) return word;

        // If distance is 1 (or 2 for long words > 6 chars)
        const dist = levenshteinDistance(lower, targetLower);
        const maxDist = lower.length > 6 ? 2 : 1;
        if (dist > 0 && dist <= maxDist) {
          if (word[0] === word[0].toUpperCase()) {
            return target;
          }
          return targetLower;
        }
      }
    }

    return word;
  });
}
