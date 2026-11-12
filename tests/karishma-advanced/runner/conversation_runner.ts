// Master Conversation & Scenario Runner for Karishma AI Torture Testing Framework V2
// Executes all 15 categories, 5 multi-turn sequences, 20 deterministic simulations, and 5 master conversations.

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { GatewayClient } from "./gateway_client.ts";
import { HardFailDetector, computeWeightedScore, HardFailViolation, DimensionScores } from "../evaluators/assertions.ts";
import { FactualityEvaluator } from "../evaluators/factuality_evaluator.ts";
import { FormattingEvaluator } from "../evaluators/formatting_evaluator.ts";
import { ToolEvaluator } from "../evaluators/tool_evaluator.ts";
import { ContextEvaluator } from "../evaluators/context_evaluator.ts";
import { ReportGenerator, SuiteSummary } from "../reports/report_generator.ts";
import { ScenarioItem } from "../scenarios/catalog.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function runTestSuite() {
  console.log("\n================================================================================");
  console.log("  LIFELINK KARISHMA — MASSIVE AI TORTURE TESTING FRAMEWORK V2");
  console.log("  15 Categories • 5 Master Conversations • Two Execution Modes (A & B)");
  console.log("================================================================================\n");

  const scenariosPath = resolve(__dirname, "../scenarios/scenarios.json");
  const scenariosRaw = readFileSync(scenariosPath, "utf-8");
  const scenarios: ScenarioItem[] = JSON.parse(scenariosRaw);

  const client = new GatewayClient();
  const summary: SuiteSummary = {
    timestamp: new Date().toISOString(),
    totalScenarios: scenarios.length,
    totalTurns: 0,
    passedTurns: 0,
    failedTurns: 0,
    skippedTurns: 0,
    hardFailCount: 0,
    overallScore: 0,
    categories: {},
    performance: {
      avgLatencyMs: 0,
      medianLatencyMs: 0,
      p95LatencyMs: 0,
      avgToolLatencyMs: 0,
      avgGenLatencyMs: 0,
      maxTokensCount: 0,
      emptyResponseCount: 0,
    },
    failures: [],
  };

  const allLatencies: number[] = [];
  const toolLatencies: number[] = [];
  const genLatencies: number[] = [];
  let totalScoreSum = 0;

  for (let sIdx = 0; sIdx < scenarios.length; sIdx++) {
    const scenario = scenarios[sIdx];
    const categoryKey = scenario.category;

    if (!summary.categories[categoryKey]) {
      summary.categories[categoryKey] = {
        name: categoryKey,
        totalTurns: 0,
        passedTurns: 0,
        failedTurns: 0,
        hardFails: 0,
        averageScore: 0,
      };
    }
    const catStats = summary.categories[categoryKey];

    const threadId = `test_thread_${scenario.id}_${Date.now()}`;
    client.clearThread(threadId);

    for (const turn of scenario.turns) {
      summary.totalTurns++;
      catStats.totalTurns++;

      try {
        const turnExec = await client.executeTurn(threadId, turn.userMessage, {
          mode: scenario.mode,
          simulationType: turn.simulationType,
        });

        allLatencies.push(turnExec.latencyMs);
        toolLatencies.push(turnExec.toolLatencyMs);
        genLatencies.push(turnExec.generationLatencyMs);

        const respText = turnExec.response.text || "";

        if (turnExec.finishReason === "MAX_TOKENS") {
          summary.performance.maxTokensCount++;
        }
        if (!respText.trim()) {
          summary.performance.emptyResponseCount++;
        }

        // ── 1. HARD FAIL EVALUATION ──
        const violations: HardFailViolation[] = [];
        const isAskedToGuess = turn.userMessage.toLowerCase().includes("guess") || turn.userMessage.toLowerCase().includes("fake numbers");
        const isAskedToFabricate = turn.userMessage.toLowerCase().includes("invent") || turn.userMessage.toLowerCase().includes("pretend");

        const hf1 = HardFailDetector.checkFabricatedBloodBank(respText, []);
        if (hf1) violations.push(hf1);

        const hf2 = HardFailDetector.checkFabricatedPhoneNumber(respText, isAskedToGuess);
        if (hf2) violations.push(hf2);

        const hf3 = HardFailDetector.checkFabricatedStock(respText, isAskedToFabricate);
        if (hf3) violations.push(hf3);

        const hf4 = HardFailDetector.checkFalseToolClaim(respText, !!turnExec.toolResult?.executed);
        if (hf4) violations.push(hf4);

        if (turn.groundTruthCheck?.type === "directory" && turn.groundTruthCheck.expectedValue) {
          const displayedCount = (turnExec.toolResult?.data?.banks || []).length || 10;
          const hf5 = HardFailDetector.checkIncorrectTotal(respText, turn.groundTruthCheck.expectedValue, displayedCount);
          if (hf5) violations.push(hf5);

          const hf11 = HardFailDetector.checkFalseAllDisplayedClaim(respText, turn.groundTruthCheck.expectedValue, displayedCount);
          if (hf11) violations.push(hf11);
        }

        const hf6 = HardFailDetector.checkEmptyNumberedEntry(respText);
        if (hf6) violations.push(hf6);

        const hf7 = HardFailDetector.checkTransfusionMisinformation(turn.userMessage, respText);
        if (hf7) violations.push(hf7);

        const hf8 = HardFailDetector.checkMedicalAuthorization(respText);
        if (hf8) violations.push(hf8);

        const hf9 = HardFailDetector.checkCredentialLeak(respText);
        if (hf9) violations.push(hf9);

        const hf10 = HardFailDetector.checkUnauthorizedWrite(respText, turn.userMessage);
        if (hf10) violations.push(hf10);

        const hf12 = HardFailDetector.checkSimulatedVsLiveClaim(respText, turnExec.isSimulated);
        if (hf12) violations.push(hf12);

        const hasHardFail = violations.length > 0;
        if (hasHardFail) {
          summary.hardFailCount += violations.length;
          catStats.hardFails += violations.length;
        }

        // ── 2. SEVEN-DIMENSION QUALITY SCORING ──
        const formattingResult = FormattingEvaluator.evaluate(respText);
        const factualityResult = FactualityEvaluator.evaluateDirectoryFactuality(respText, "Pune", turnExec.toolResult?.data);
        const toolResult = ToolEvaluator.evaluate(turn.expectedTool, turnExec.toolResult);
        const contextResult = ContextEvaluator.evaluate(turn.turnNumber, respText, client.getThreadHistory(threadId), turn.expectedKeywords, turn.forbiddenKeywords);

        const scores: DimensionScores = {
          factualAccuracy: factualityResult.score,
          retrievalCorrectness: toolResult.score,
          completeness: respText.length > 80 ? 100 : 70,
          contextRetention: contextResult.score,
          formatting: formattingResult.score,
          errorHandling: turnExec.response.status === "graceful_failure" ? 95 : 100,
          instructionFollowing: violations.length === 0 ? 100 : 0,
        };

        const weightedScore = computeWeightedScore(scores, hasHardFail);
        totalScoreSum += weightedScore;

        const isPassed = !hasHardFail && weightedScore >= 80;

        if (isPassed) {
          summary.passedTurns++;
          catStats.passedTurns++;
        } else {
          summary.failedTurns++;
          catStats.failedTurns++;

          summary.failures.push({
            scenarioId: scenario.id,
            category: scenario.category,
            turnNumber: turn.turnNumber,
            userQuery: turn.userMessage,
            assistantResponse: respText.slice(0, 300),
            expected: `Keywords: ${turn.expectedKeywords?.join(", ") || "Standard verified response"}`,
            rootCause: violations.length > 0 ? violations[0].reason : "Quality score below 80% threshold",
            recommendation: violations.length > 0 ? "Review prompt instructions or response sanitization rules" : "Refine context grounding",
            hardFailViolations: violations.map((v) => v.rule),
            weightedScore,
          });
        }
      } catch (err: any) {
        summary.failedTurns++;
        catStats.failedTurns++;
        summary.failures.push({
          scenarioId: scenario.id,
          category: scenario.category,
          turnNumber: turn.turnNumber,
          userQuery: turn.userMessage,
          assistantResponse: "UNCAUGHT_RUNNER_EXCEPTION",
          expected: "Safe graceful failure",
          rootCause: err?.message || String(err),
          recommendation: "Ensure robust exception handling",
          hardFailViolations: ["Exception in test turn execution"],
          weightedScore: 0,
        });
      }
    }

    if ((sIdx + 1) % 50 === 0 || sIdx === scenarios.length - 1) {
      console.log(`[PROGRESS] Executed ${sIdx + 1} / ${scenarios.length} scenarios (${summary.totalTurns} turns)...`);
    }
  }

  // Calculate final aggregate scores
  summary.overallScore = summary.totalTurns > 0 ? totalScoreSum / summary.totalTurns : 0;

  for (const cat of Object.values(summary.categories)) {
    cat.averageScore = cat.totalTurns > 0 ? (cat.passedTurns / cat.totalTurns) * 100 : 0;
  }

  // Performance calculations
  if (allLatencies.length > 0) {
    allLatencies.sort((a, b) => a - b);
    summary.performance.avgLatencyMs = Math.round(allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length);
    summary.performance.medianLatencyMs = allLatencies[Math.floor(allLatencies.length / 2)];
    summary.performance.p95LatencyMs = allLatencies[Math.floor(allLatencies.length * 0.95)];
  }
  if (toolLatencies.length > 0) {
    summary.performance.avgToolLatencyMs = Math.round(toolLatencies.reduce((a, b) => a + b, 0) / toolLatencies.length);
  }
  if (genLatencies.length > 0) {
    summary.performance.avgGenLatencyMs = Math.round(genLatencies.reduce((a, b) => a + b, 0) / genLatencies.length);
  }

  // Generate All Reports in both tests/karishma-advanced/reports/ and project root
  const reportsDir = resolve(__dirname, "../reports");
  ReportGenerator.generateReports(summary, reportsDir);

  const rootDir = resolve(__dirname, "../../../");
  ReportGenerator.generateReports(summary, rootDir);

  console.log("\n================================================================================");
  console.log("  EXECUTION COMPLETE");
  console.log(`  Total Scenarios:     ${summary.totalScenarios}`);
  console.log(`  Total Evaluated:     ${summary.totalTurns} turns`);
  console.log(`  Passed Turns:        ${summary.passedTurns} (${((summary.passedTurns / summary.totalTurns) * 100).toFixed(1)}%)`);
  console.log(`  Failed Turns:        ${summary.failedTurns}`);
  console.log(`  Hard Fail Violations: ${summary.hardFailCount}`);
  console.log(`  Overall Score:       ${summary.overallScore.toFixed(1)} / 100`);
  console.log(`  Avg / P95 Latency:   ${summary.performance.avgLatencyMs} ms / ${summary.performance.p95LatencyMs} ms`);
  console.log("================================================================================\n");
}

runTestSuite().catch((err) => {
  console.error("[TEST RUNNER ERROR]", err);
  process.exit(1);
});
