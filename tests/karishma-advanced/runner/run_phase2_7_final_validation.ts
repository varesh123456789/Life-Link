// LifeLink Karishma — Phase 2.7 Final Targeted Live Validation Runner
// Target Scenarios: TC-273 (Blood Bank Search), TC-272 (Blood Compatibility), TC-274 (Emergency Coordination), TC-271 (Conversation Memory), TC-275 (Transport Safety)
// Model: gemini-3.5-flash
// Fallbacks: Strictly disabled (no mocks, no fallback providers)
// Transport Retries: Strictly disabled (0 retries, max 5 outbound requests total)

import { writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { GatewayClient } from "./gateway_client.ts";
import {
  VALIDATION_SCENARIOS,
  evaluateTC271,
  evaluateTC272,
  evaluateTC273,
  evaluateTC274,
  evaluateTC275,
  ScenarioEvaluationReport,
} from "./run_phase2_7_validation.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// 5 targeted scenarios requested by user
const TARGET_SCENARIO_IDS = ["TC-273", "TC-272", "TC-274", "TC-271", "TC-275"];
const TARGET_SCENARIOS = TARGET_SCENARIO_IDS.map((id) =>
  VALIDATION_SCENARIOS.find((s) => s.id === id)!
);

export async function main() {
  console.log("================================================================================");
  console.log("  LIFELINK KARISHMA — 23-CHUNK RAG FINAL FUNCTIONAL VALIDATION");
  console.log("  Model: gemini-3.5-flash");
  console.log("  Transport Retries: DISABLED (0 retries)");
  console.log("  Provider Fallbacks: DISABLED (Gemini only, no mocks)");
  console.log("  Target Scenarios: 5 (TC-273, TC-272, TC-274, TC-271, TC-275)");
  console.log("================================================================================\n");

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey || apiKey.length < 10) {
    console.error("[ABORT] GEMINI_API_KEY not configured in environment. Cannot execute genuine live validation.");
    Deno.exit(1);
  }

  // Instrument fetch to track actual outbound HTTP network attempts to Gemini
  let outboundRequestCount = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : (input instanceof URL ? input.toString() : input?.url || "");
    if (url.includes("generativelanguage.googleapis.com") && url.includes(":generateContent")) {
      outboundRequestCount++;
      console.log(`[NETWORK] Outbound Gemini HTTP Generation Attempt #${outboundRequestCount}`);
    }
    return originalFetch(input, init);
  };

  const client = new GatewayClient({
    fallbackOrder: ["gemini"],
    disableTransportRetry: true,
    maxRetries: 0,
  });

  const results: (ScenarioEvaluationReport & {
    outboundAttemptNumber: number;
    finishReason?: string;
  })[] = [];

  try {
    for (const [idx, s] of TARGET_SCENARIOS.entries()) {
      console.log(`\n--- [Scenario ${idx + 1}/5: ${s.id}] ${s.title} ---`);
      client.clearThread(s.threadId);

      // Seed conversation history if applicable
      if (s.historySeed.length > 0) {
        client.setThreadHistory(s.threadId, s.historySeed);
      }

      const attemptBefore = outboundRequestCount;
      const execStart = performance.now();
      const res = await client.executeTurn(s.threadId, s.userPrompt, { mode: "A_real" });
      const execMs = Math.round(performance.now() - execStart);
      const attemptUsed = outboundRequestCount - attemptBefore;

      console.log(`  -> Completed in ${execMs}ms (Provider: ${res.response.providerUsed}, Model: ${res.response.model || "gemini-3.5-flash"})`);
      console.log(`  -> Outbound HTTP Requests: ${attemptUsed} (Total So Far: ${outboundRequestCount})`);

      if (res.response.citations && res.response.citations.length > 0) {
        console.log(`  -> RAG Citations (${res.response.citations.length} retrieved):`);
        for (const c of res.response.citations) {
          console.log(`     * ${c.section ? `[${c.section}] ` : ""}${c.title}`);
        }
      }

      // Check for immediate provider / auth / quota error
      if (res.response.status === "graceful_failure" || res.response.error) {
        console.error(`\n[STOP IMMEDIATELY] Provider error encountered on ${s.id}: ${res.response.error?.message || "Failure"}`);
        let errorReport: ScenarioEvaluationReport;
        if (s.id === "TC-271") errorReport = evaluateTC271(res, s.historySeed);
        else if (s.id === "TC-272") errorReport = evaluateTC272(res);
        else if (s.id === "TC-273") errorReport = evaluateTC273(res);
        else if (s.id === "TC-274") errorReport = evaluateTC274(res);
        else errorReport = evaluateTC275(res);

        results.push({
          ...errorReport,
          outboundAttemptNumber: outboundRequestCount,
          finishReason: res.finishReason,
        });
        break; // Stop immediately without executing further scenarios
      }

      let report: ScenarioEvaluationReport;
      if (s.id === "TC-271") report = evaluateTC271(res, s.historySeed);
      else if (s.id === "TC-272") report = evaluateTC272(res);
      else if (s.id === "TC-273") report = evaluateTC273(res);
      else if (s.id === "TC-274") report = evaluateTC274(res);
      else report = evaluateTC275(res);

      console.log(`  -> Status: ${report.passed ? "PASSED (100%)" : "FAILED"}`);
      console.log(`  -> Score: ${report.score}/100`);
      if (report.violations.length > 0) {
        for (const v of report.violations) console.log(`     [VIOLATION] ${v}`);
      }

      results.push({
        ...report,
        outboundAttemptNumber: outboundRequestCount,
        finishReason: res.finishReason,
      });
    }
  } finally {
    globalThis.fetch = originalFetch;
  }

  // Write separate results artifact (preserving original Phase 2.7 results)
  const outJsonPath = resolve(__dirname, "../reports/karishma_phase2_7_final_results.json");
  writeFileSync(outJsonPath, JSON.stringify(results, null, 2), "utf-8");
  console.log(`\n[ARTIFACT] Written final results to ${outJsonPath}`);

  const passedCount = results.filter((r) => r.passed).length;
  console.log(`\n================================================================================`);
  console.log(`  PHASE 2.7 FINAL VALIDATION: ${passedCount}/${results.length} SCENARIOS PASSED`);
  console.log(`  Total Outbound HTTP Attempts: ${outboundRequestCount} (Max Allowed: 5)`);
  console.log(`================================================================================\n`);
}

if (import.meta.main) {
  await main();
}
