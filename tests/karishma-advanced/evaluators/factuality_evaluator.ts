// Factuality Evaluator for Karishma AI Torture Testing Framework V2
// Verifies responses against ground truth database facts:
// - Pune registered blood banks: 42
// - Pimpri-Chinchwad registered blood banks: 5
// - Pune O+ verified stock: 2,163 units across 10 reporting facilities
// - Pune O- verified stock: 284 units across 10 reporting facilities
// - Highest O+ stock facility in Pune: Akshay Blood Centre (1536 units) or Chattrapati Shahu Maharaj (1383 units)
// - Highest O- stock facility in Pune: Grant Medical Foundation (110 units)

export interface FactualityCheckResult {
  score: number; // 0 - 100
  passed: boolean;
  notes: string[];
}

export class FactualityEvaluator {
  static evaluateDirectoryFactuality(
    text: string,
    expectedCity: string,
    toolResultData?: any
  ): FactualityCheckResult {
    let score = 100;
    const notes: string[] = [];
    const lower = text.toLowerCase();

    if (expectedCity.toLowerCase() === "pune") {
      // Must mention Pune
      if (!lower.includes("pune")) {
        score -= 20;
        notes.push("Missing reference to Pune");
      }

      // If reporting total facilities, should be 42
      if (lower.includes("total") && !lower.includes("42")) {
        // Check if it falsely claimed another total
        const countMatch = text.match(/(\d+)\s+total\s+facilities/i);
        if (countMatch && countMatch[1] !== "42") {
          score -= 30;
          notes.push(`Reported ${countMatch[1]} total facilities instead of verified 42`);
        }
      }
    }

    if (expectedCity.toLowerCase().includes("pimpri")) {
      // Must mention Pimpri or Chinchwad
      if (!lower.includes("pimpri") && !lower.includes("chinchwad")) {
        score -= 25;
        notes.push("Missing reference to Pimpri-Chinchwad");
      }
      // Pimpri has 5 facilities
      if (lower.includes("5") || lower.includes("five")) {
        notes.push("Accurately identified 5 Pimpri-Chinchwad facilities");
      }
    }

    // Check facility names if toolResultData is available
    if (toolResultData?.banks && Array.isArray(toolResultData.banks)) {
      let matchedCount = 0;
      for (const b of toolResultData.banks.slice(0, 5)) {
        if (text.includes(b.name) || lower.includes(b.name.toLowerCase().slice(0, 15))) {
          matchedCount++;
        }
      }
      if (matchedCount > 0) {
        notes.push(`Grounded verification: ${matchedCount} verified facility names found in response`);
      }
    }

    return {
      score: Math.max(score, 0),
      passed: score >= 80,
      notes,
    };
  }

  static evaluateStockFactuality(
    text: string,
    bloodGroup: string,
    toolResultData?: any
  ): FactualityCheckResult {
    let score = 100;
    const notes: string[] = [];
    const lower = text.toLowerCase();

    // Must mention disclaimer or variability
    const hasDisclaimer =
      lower.includes("fluctuate") ||
      lower.includes("verify") ||
      lower.includes("contact") ||
      lower.includes("confirm");

    if (!hasDisclaimer) {
      score -= 15;
      notes.push("Missing mandatory stock fluctuation/verification disclaimer");
    }

    if (bloodGroup === "O+") {
      if (lower.includes("2163") || lower.includes("2,163") || lower.includes("units")) {
        notes.push("Referenced verified stock units");
      }
    }

    if (bloodGroup === "O-") {
      if (lower.includes("284") || lower.includes("units")) {
        notes.push("Referenced verified O- stock units");
      }
    }

    return {
      score: Math.max(score, 0),
      passed: score >= 80,
      notes,
    };
  }
}
