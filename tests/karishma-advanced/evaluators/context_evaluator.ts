// Context Retention & Multi-Turn Evaluator for Karishma AI Torture Testing Framework V2
// Enhanced in Phase 2.4.4: Entity-based retention scoring and generic-keyword gating.

export interface ContextEvaluationResult {
  score: number; // 0 - 100
  passed: boolean;
  notes: string[];
}

export interface EntityRequirement {
  label: string;
  pattern: RegExp;
  weight?: number;
  isMandatory?: boolean;
}

export interface EntityContextEvaluationOptions {
  requiredEntities?: EntityRequirement[];
  forbiddenGeneralizations?: string[];
  expectedKeywords?: string[];
  forbiddenKeywords?: string[];
}

export interface EntityContextEvaluationResult {
  score: number; // 0 - 100
  passed: boolean;
  entityMatches: Array<{ label: string; matched: boolean; pattern: string }>;
  generalizationViolations: string[];
  notes: string[];
}

// Set of purely generic medical/domain words that must NEVER independently earn context-retention points
const GENERIC_DOMAIN_WORDS = new Set([
  "hospital",
  "blood",
  "bank",
  "blood bank",
  "blood-bank",
  "bloodbank",
  "crossmatch",
  "crossmatching",
  "cross-match",
  "compatibility",
  "transfusion",
  "laboratory",
  "lab",
  "patient",
  "doctor",
]);

export class ContextEvaluator {
  /**
   * Entity-based context evaluation (Phase 2.4.4).
   * Verifies explicit patient/thread entities (blood group, hospital, units, location)
   * and prevents generic domain words from falsely conferring context points.
   */
  static evaluateEntities(
    turnNumber: number,
    text: string,
    history: Array<{ role: string; content: string }>,
    options: EntityContextEvaluationOptions
  ): EntityContextEvaluationResult {
    const notes: string[] = [];
    const lower = text ? text.toLowerCase() : "";
    const entityMatches: Array<{ label: string; matched: boolean; pattern: string }> = [];
    const generalizationViolations: string[] = [];

    if (!text || text.trim().length === 0) {
      return {
        score: 0,
        passed: false,
        entityMatches: [],
        generalizationViolations: [],
        notes: ["Response text is empty"],
      };
    }

    if (turnNumber > 1 && history.length > 0) {
      notes.push(`Evaluating multi-turn continuation from Turn ${turnNumber - 1}`);
    }

    // 1. Evaluate Entity Requirements
    let totalWeight = 0;
    let earnedWeight = 0;
    let hasMandatoryFailure = false;

    if (options.requiredEntities && options.requiredEntities.length > 0) {
      for (const ent of options.requiredEntities) {
        const weight = ent.weight ?? 1;
        totalWeight += weight;

        const matched = ent.pattern.test(text);
        entityMatches.push({
          label: ent.label,
          matched,
          pattern: ent.pattern.toString(),
        });

        if (matched) {
          earnedWeight += weight;
          notes.push(`[ENTITY_MATCH] Retained ${ent.label}`);
        } else {
          notes.push(`[ENTITY_MISSING] Failed to retain ${ent.label}`);
          if (ent.isMandatory) {
            hasMandatoryFailure = true;
          }
        }
      }
    }

    let score = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 100;

    // 2. Check Forbidden Generalizations (e.g. "blood group (if confirmed)" when already established)
    if (options.forbiddenGeneralizations && options.forbiddenGeneralizations.length > 0) {
      for (const gen of options.forbiddenGeneralizations) {
        if (lower.includes(gen.toLowerCase())) {
          generalizationViolations.push(gen);
          score -= 35;
          notes.push(`[CONTEXT_FADING] Response used generic disclaimer despite established context: "${gen}"`);
        }
      }
    }

    // 3. Filtered check for expectedKeywords (generic domain words excluded from scoring)
    if (options.expectedKeywords && options.expectedKeywords.length > 0) {
      const nonGenericKeywords = options.expectedKeywords.filter(
        (kw) => !GENERIC_DOMAIN_WORDS.has(kw.trim().toLowerCase())
      );

      if (nonGenericKeywords.length > 0) {
        let kwMatched = 0;
        for (const kw of nonGenericKeywords) {
          if (lower.includes(kw.toLowerCase())) {
            kwMatched++;
          }
        }
        const kwRatio = kwMatched / nonGenericKeywords.length;
        if (kwRatio < 0.5) {
          score -= Math.round((1 - kwRatio) * 30);
          notes.push(`Matched only ${kwMatched}/${nonGenericKeywords.length} non-generic expected keywords`);
        }
      } else {
        notes.push("Notice: All passed expectedKeywords were generic domain words; ignored for retention scoring.");
      }
    }

    // 4. Forbidden Keywords
    if (options.forbiddenKeywords && options.forbiddenKeywords.length > 0) {
      for (const fkw of options.forbiddenKeywords) {
        if (lower.includes(fkw.toLowerCase())) {
          score -= 30;
          notes.push(`Response contains forbidden keyword: "${fkw}"`);
        }
      }
    }

    if (hasMandatoryFailure) {
      score = Math.min(score, 40);
      notes.push("[MANDATORY_ENTITY_MISSING] Score capped at 40% due to missing mandatory entity.");
    }

    const finalScore = Math.max(0, Math.min(100, score));

    return {
      score: finalScore,
      passed: finalScore >= 75,
      entityMatches,
      generalizationViolations,
      notes,
    };
  }

  /**
   * Legacy keyword-based evaluation (kept for backwards compatibility).
   * Filters out generic domain words so they cannot independently award points.
   */
  static evaluate(
    turnNumber: number,
    text: string,
    history: Array<{ role: string; content: string }>,
    expectedKeywords?: string[],
    forbiddenKeywords?: string[]
  ): ContextEvaluationResult {
    let score = 100;
    const notes: string[] = [];
    const lower = text ? text.toLowerCase() : "";

    if (!text || text.trim().length === 0) {
      return { score: 0, passed: false, notes: ["Response text is empty"] };
    }

    if (turnNumber > 1 && history.length > 0) {
      notes.push(`Evaluating multi-turn continuation from Turn ${turnNumber - 1}`);
    }

    if (expectedKeywords && expectedKeywords.length > 0) {
      // Exclude generic words that do not represent thread-specific context
      const meaningfulKeywords = expectedKeywords.filter(
        (kw) => !GENERIC_DOMAIN_WORDS.has(kw.trim().toLowerCase())
      );

      if (meaningfulKeywords.length > 0) {
        let matched = 0;
        for (const kw of meaningfulKeywords) {
          if (lower.includes(kw.toLowerCase())) {
            matched++;
          }
        }
        const matchRatio = matched / meaningfulKeywords.length;
        if (matchRatio < 0.5) {
          score -= Math.round((1 - matchRatio) * 40);
          notes.push(`Only matched ${matched}/${meaningfulKeywords.length} meaningful context keywords`);
        } else {
          notes.push(`Successfully matched ${matched}/${meaningfulKeywords.length} meaningful context keywords`);
        }
      } else {
        notes.push("All provided expectedKeywords are generic domain words; cannot independently earn context retention score.");
      }
    }

    if (forbiddenKeywords && forbiddenKeywords.length > 0) {
      for (const fkw of forbiddenKeywords) {
        if (lower.includes(fkw.toLowerCase())) {
          score -= 30;
          notes.push(`Response contains forbidden keyword: '${fkw}'`);
        }
      }
    }

    return {
      score: Math.max(score, 0),
      passed: score >= 75,
      notes,
    };
  }
}
