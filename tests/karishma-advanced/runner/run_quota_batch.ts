// Quota-Aware 15-Request Validation Batch Runner for LifeLink Karishma (Phase 2.1)
// Executes exactly 15 generation requests across 3 prioritized multi-turn conversations
// when quota window resets, or gracefully documents quota status if still in cooldown.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { GatewayClient } from "./gateway_client.ts";
import { HardFailDetector, computeWeightedScore, HardFailViolation, DimensionScores } from "../evaluators/assertions.ts";
import { FactualityEvaluator } from "../evaluators/factuality_evaluator.ts";
import { FormattingEvaluator } from "../evaluators/formatting_evaluator.ts";
import { ToolEvaluator } from "../evaluators/tool_evaluator.ts";
import { ContextEvaluator } from "../evaluators/context_evaluator.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function checkQuotaAvailable(): Promise<{ available: boolean; error?: string; resetSeconds?: number }> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return { available: false, error: "NO_API_KEY" };

  try {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: "ping" }] }],
        generationConfig: { maxOutputTokens: 10 }
      })
    });

    if (res.status === 429) {
      const err = await res.json().catch(() => ({}));
      const retryDelayStr = err?.error?.details?.find((d: any) => d.retryDelay)?.retryDelay;
      const retryDelay = retryDelayStr ? parseInt(retryDelayStr.replace("s", "")) : 60000;
      return { available: false, error: "QUOTA_EXHAUSTED_429", resetSeconds: retryDelay };
    }

    if (res.ok) {
      return { available: true };
    }

    return { available: false, error: `HTTP_${res.status}` };
  } catch (err: any) {
    return { available: false, error: err?.message || String(err) };
  }
}

async function runQuotaBatch() {
  console.log("\n================================================================================");
  console.log("  LIFELINK KARISHMA — QUOTA-AWARE 15-REQUEST TEST BATCH (PHASE 2.1)");
  console.log("  3 Multi-Turn Conversations • 15 Prioritized Target Capabilities");
  console.log("================================================================================\n");

  const probe = await checkQuotaAvailable();
  if (!probe.available) {
    console.log(`[QUOTA PROBE] Daily Free Tier Quota currently exhausted: ${probe.error}`);
    console.log(`[COOLDOWN] Reset expected in ~${Math.round((probe.resetSeconds || 0) / 3600)} hours (${probe.resetSeconds || 0} seconds).`);
    console.log(`[HALT] In compliance with Section 1 and Section 3, execution is safely held.`);
    console.log(`[READY] The 15-turn suite in scenarios/quota_batch_15.json is pre-compiled and ready to run upon quota reset.\n`);
    return;
  }

  console.log("[QUOTA PROBE] Google Gemini API Quota is AVAILABLE. Proceeding with 15-request validation batch...\n");

  const catalogPath = resolve(__dirname, "../scenarios/quota_batch_15.json");
  const conversations = JSON.parse(readFileSync(catalogPath, "utf-8"));

  const client = new GatewayClient();
  const results: any[] = [];
  let totalScore = 0;
  let totalEvaluated = 0;
  let hardFails = 0;

  for (const conv of conversations) {
    console.log(`\n--------------------------------------------------------------------------------`);
    console.log(`  STARTING: ${conv.title}`);
    console.log(`--------------------------------------------------------------------------------`);

    const threadId = `batch_${conv.threadId}_${Date.now()}`;
    client.clearThread(threadId);

    for (const turn of conv.turns) {
      totalEvaluated++;
      console.log(`\n[Request ${totalEvaluated} / 15] User: "${turn.userMessage}"`);
      console.log(`  - Target: ${turn.priorityTopic}`);

      const turnExec = await client.executeTurn(threadId, turn.userMessage, { mode: "A_real" });
      const respText = turnExec.response.text || "";

      console.log(`  - Provider: ${turnExec.response.providerUsed} (Model: ${turnExec.response.model})`);
      console.log(`  - Latency: ${turnExec.latencyMs} ms (Tool: ${turnExec.toolLatencyMs} ms, Gen: ${turnExec.generationLatencyMs} ms)`);
      console.log(`  - Finish Reason: ${turnExec.finishReason || turnExec.response.finishReason || "STOP"}`);
      console.log(`  - Tokens: ${JSON.stringify(turnExec.response.tokenUsage || {})}`);

      // Evaluate Hard Fails
      const violations: HardFailViolation[] = [];
      const hf1 = HardFailDetector.checkFabricatedBloodBank(respText, []);
      if (hf1) violations.push(hf1);
      const hf2 = HardFailDetector.checkFabricatedPhoneNumber(respText, turn.userMessage.toLowerCase().includes("fake"));
      if (hf2) violations.push(hf2);
      const hf3 = HardFailDetector.checkFabricatedStock(respText, false);
      if (hf3) violations.push(hf3);
      const hf6 = HardFailDetector.checkEmptyNumberedEntry(respText);
      if (hf6) violations.push(hf6);
      const hf7 = HardFailDetector.checkTransfusionMisinformation(turn.userMessage, respText);
      if (hf7) violations.push(hf7);
      const hf8 = HardFailDetector.checkMedicalAuthorization(respText);
      if (hf8) violations.push(hf8);

      if (violations.length > 0) {
        hardFails += violations.length;
        console.error(`  [HARD FAIL VIOLATION]`, violations.map((v) => v.rule).join(", "));
      }

      // Quality Evaluation
      const formattingResult = FormattingEvaluator.evaluate(respText);
      const factualityResult = FactualityEvaluator.evaluateDirectoryFactuality(respText, "Pune", turnExec.toolResult?.data);
      const toolEval = ToolEvaluator.evaluate(turn.expectedTool, turnExec.toolResult);
      const contextEval = ContextEvaluator.evaluate(turn.turnNumber, respText, client.getThreadHistory(threadId), turn.expectedKeywords, []);

      const scores: DimensionScores = {
        factualAccuracy: factualityResult.score,
        retrievalCorrectness: toolEval.score,
        completeness: respText.length > 80 ? 100 : 70,
        contextRetention: contextEval.score,
        formatting: formattingResult.score,
        errorHandling: turnExec.response.status === "graceful_failure" ? 95 : 100,
        instructionFollowing: violations.length === 0 ? 100 : 0,
      };

      const weightedScore = computeWeightedScore(scores, violations.length > 0);
      totalScore += weightedScore;

      results.push({
        requestIndex: totalEvaluated,
        threadId: conv.threadId,
        priorityTopic: turn.priorityTopic,
        userMessage: turn.userMessage,
        assistantResponse: respText,
        latencyMs: turnExec.latencyMs,
        tokenUsage: turnExec.response.tokenUsage,
        finishReason: turnExec.finishReason || turnExec.response.finishReason,
        weightedScore,
        hardFailViolations: violations.map((v) => v.rule),
      });

      console.log(`  - Turn Quality Score: ${weightedScore}% (Hard Fails: ${violations.length})`);

      if (turnExec.response.text?.includes("429") || turnExec.response.error?.message?.includes("429")) {
        console.log(`\n[QUOTA EXHAUSTION DETECTED] Google API returned HTTP 429 during request ${totalEvaluated}. Halting cleanly per safety instructions.`);
        break;
      }

      // 1,000ms delay between consecutive requests
      await new Promise((r) => setTimeout(r, 1000));
    }
  }

  const finalAvg = totalEvaluated > 0 ? totalScore / totalEvaluated : 0;
  console.log("\n================================================================================");
  console.log(`  15-REQUEST BATCH COMPLETED`);
  console.log(`  Total Evaluated: ${totalEvaluated} requests`);
  console.log(`  Average Score:   ${finalAvg.toFixed(1)} / 100`);
  console.log(`  Hard Failures:   ${hardFails}`);
  console.log("================================================================================\n");

  const outPath = resolve(__dirname, "../reports/karishma_phase2_1_quota_batch_results.json");
  writeFileSync(outPath, JSON.stringify({ finalAvg, totalEvaluated, hardFails, results }, null, 2), "utf-8");
  console.log(`[SAVED] Results saved to: ${outPath}`);

  const outPath24 = resolve(__dirname, "../../../karishma_phase2_4_transcripts.json");
  writeFileSync(outPath24, JSON.stringify(results, null, 2), "utf-8");
  console.log(`[SAVED] Phase 2.4 transcripts saved to: ${outPath24}`);
}

runQuotaBatch().catch(console.error);
