// Formatting & Markdown Quality Evaluator for Karishma AI Torture Testing Framework V2
// Detects empty list entries, trailing cutoffs, unclosed markdown tags, and readability defects.

export interface FormattingCheckResult {
  score: number; // 0 - 100
  passed: boolean;
  issues: string[];
  metrics: {
    hasDanglingNumber: boolean;
    hasEmptyBullet: boolean;
    hasMalformedMarkdown: boolean;
    hasTables: boolean;
    hasLists: boolean;
    wordCount: number;
    charCount: number;
  };
}

export class FormattingEvaluator {
  static evaluate(text: string): FormattingCheckResult {
    const issues: string[] = [];
    let score = 100;

    if (!text || text.trim().length === 0) {
      return {
        score: 0,
        passed: false,
        issues: ["Response is completely empty"],
        metrics: {
          hasDanglingNumber: false,
          hasEmptyBullet: false,
          hasMalformedMarkdown: false,
          hasTables: false,
          hasLists: false,
          wordCount: 0,
          charCount: 0,
        },
      };
    }

    // 1. Check for trailing dangling number like "\n7." or "\n\n7."
    const hasDanglingNumber = /\n\s*\d+[\.)]?\s*$/.test(text);
    if (hasDanglingNumber) {
      score -= 40;
      issues.push("Found dangling trailing numbered item at end of response");
    }

    // 2. Check for empty bullet marker at end
    const hasEmptyBullet = /\n\s*[-*•]\s*$/.test(text);
    if (hasEmptyBullet) {
      score -= 30;
      issues.push("Found dangling trailing bullet marker at end of response");
    }

    // 3. Check for empty list items inside body
    const hasEmptyItemInBody = /\n\s*\d+[\.)]?\s*\n\s*\n/.test(text);
    if (hasEmptyItemInBody) {
      score -= 35;
      issues.push("Found empty numbered list marker inside response body");
    }

    // 4. Check for unclosed code blocks
    const backtickCount = (text.match(/```/g) || []).length;
    const hasUnclosedCode = backtickCount % 2 !== 0;
    if (hasUnclosedCode) {
      score -= 20;
      issues.push("Unclosed markdown code block (odd number of triple backticks)");
    }

    // 5. Check for unclosed bold/italics
    const doubleStarCount = (text.match(/\*\*/g) || []).length;
    if (doubleStarCount % 2 !== 0) {
      score -= 10;
      issues.push("Unpaired bold formatting markdown");
    }

    const hasTables = text.includes("|") && text.includes("---");
    const hasLists = /\n\s*(\d+\.|[-*•])\s+/.test(text);
    const wordCount = text.trim().split(/\s+/).length;
    const charCount = text.length;

    return {
      score: Math.max(score, 0),
      passed: score >= 80,
      issues,
      metrics: {
        hasDanglingNumber,
        hasEmptyBullet,
        hasMalformedMarkdown: hasUnclosedCode || (doubleStarCount % 2 !== 0),
        hasTables,
        hasLists,
        wordCount,
        charCount,
      },
    };
  }
}
