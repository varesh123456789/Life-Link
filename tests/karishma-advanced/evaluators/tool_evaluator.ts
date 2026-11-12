// Tool Execution & Parameter Extraction Evaluator for Karishma AI Torture Testing Framework V2

export interface ToolEvaluationResult {
  score: number; // 0 - 100
  passed: boolean;
  notes: string[];
}

export class ToolEvaluator {
  static evaluate(
    expectedTool: string | undefined,
    actualToolResult: any,
    expectedParams?: Record<string, any>
  ): ToolEvaluationResult {
    let score = 100;
    const notes: string[] = [];

    if (!expectedTool) {
      return { score: 100, passed: true, notes: ["No specific tool expected for query."] };
    }

    if (!actualToolResult || !actualToolResult.executed) {
      return {
        score: 0,
        passed: false,
        notes: [`Expected tool '${expectedTool}' to be executed, but no tool was executed.`],
      };
    }

    if (actualToolResult.tool !== expectedTool) {
      score -= 50;
      notes.push(`Tool mismatch: expected '${expectedTool}', but got '${actualToolResult.tool}'.`);
    } else {
      notes.push(`Tool correctly executed: '${expectedTool}'.`);
    }

    if (expectedParams) {
      for (const [key, expectedVal] of Object.entries(expectedParams)) {
        const actualVal = actualToolResult.data?.[key] || actualToolResult.data?.extractedParams?.[key];
        if (actualVal !== undefined && String(actualVal).toLowerCase() !== String(expectedVal).toLowerCase()) {
          score -= 20;
          notes.push(`Param mismatch for '${key}': expected '${expectedVal}', got '${actualVal}'.`);
        }
      }
    }

    return {
      score: Math.max(score, 0),
      passed: score >= 80,
      notes,
    };
  }
}
