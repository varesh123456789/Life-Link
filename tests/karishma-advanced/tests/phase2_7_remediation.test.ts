// Phase 2.7 Remediation Offline Regression Tests
// Tests the four targeted offline fixes:
//   1. AB plasma universal ABO donor instruction (no AB+ description)
//   2. Conversation memory and patient entity grounding (TC-271: Sassoon, B-, 2 units, Pune)
//   3. Emergency truncation & footer restriction (no directory footer on emergency guidance, honest MAX_TOKENS)
//   4. Configurable transport retries (0 retries when disabled, 1 retry by default)

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AIOrchestrator } from "../../../supabase/functions/karishma-gateway/lib/orchestrator.ts";
import {
  sanitizeGeneratedResponse,
  createAdapter,
  DEFAULT_CONFIGS,
} from "../../../supabase/functions/karishma-gateway/adapters/index.ts";

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 1: Plasma Compatibility Instructions
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Remediation 1: System prompt codifies AB plasma universal donor and forbids AB+ description", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Can an AB patient receive O plasma?");

  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("AB plasma is the universal ABO plasma donor (plasma contains neither anti-A nor anti-B antibodies)"), true);
  assertEquals(req.systemPrompt.includes("Do not describe universal plasma as specifically AB-positive"), true);
  assertEquals(req.systemPrompt.includes("plasma compatibility is ABO-defined and not restricted by Rh factor"), true);
  assertEquals(req.systemPrompt.includes("AB-positive is the universal plasma donor"), false, "Must NOT contain AB-positive universal plasma claim");
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 2: Conversation Memory & Patient Entity Grounding
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Remediation 2: System prompt contains explicit memory grounding and prohibits re-asking established entities", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Create an action plan for our family", 4, undefined, {
    history: [
      { role: "user", content: "Patient admitted at Sassoon General Hospital in Pune needs 2 units of B-negative blood." },
      { role: "assistant", content: "Understood. Coordinating for 2 units of B-negative at Sassoon General Hospital in Pune." },
    ],
  });

  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("CONVERSATION MEMORY & PATIENT ENTITY GROUNDING"), true);
  assertEquals(req.systemPrompt.includes("Always ground follow-up responses in patient parameters already established in earlier turns"), true);
  assertEquals(req.systemPrompt.includes("Under NO circumstances ask the user to re-supply or clarify hospital name, city, blood group, component, or unit count if they have already been stated earlier"), true);
  assertEquals(req.systemPrompt.includes("confirm that you already have the established parameters on record and proceed with specific, grounded guidance"), true);

  // Verify all four TC-271 entities survive in history
  const historyText = JSON.stringify(req.history);
  assertEquals(historyText.includes("Sassoon General Hospital"), true, "Hospital entity must be preserved");
  assertEquals(historyText.includes("Pune"), true, "Location entity must be preserved");
  assertEquals(historyText.includes("B-negative"), true, "Blood group entity must be preserved");
  assertEquals(historyText.includes("2 units"), true, "Quantity entity must be preserved");
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 3: Emergency Truncation & Footer Restriction
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Remediation 3a: Truncated emergency protocol does NOT append directory footer", () => {
  const truncatedEmergencyPlan = `Here is the step-by-step emergency coordination protocol:

1. **Direct Hospital Coordination & Official Requisition**
   * Speak immediately with your relative's treating physician and hospital blood bank.

2. **Confirm Exact Component & Requirements**
   * Verify blood group, component, and quantity.

3. **Locate Nearby Facilities & Broadcast Requisitions**
   * Search facilities and alert standby donors.

4. **Verify Physical Availability Before Travel**
   * Always call the target blood bank directly to confirm stock.
   * Note: Life-Link directory stock details are synchronized daily at 03:30 AM IST from`;

  // Sanitizing with MAX_TOKENS finishReason and emergency intent
  const sanitized = sanitizeGeneratedResponse(truncatedEmergencyPlan, "MAX_TOKENS", "emergency");

  // Must NOT append directory search footer
  assertEquals(sanitized.includes("Showing top results"), false, "Directory search footer must NOT appear on emergency plan");
  assertEquals(sanitized.includes("[Directory](/directory)"), false, "Must not append directory explore link to emergency protocol");
  // Cleanly ends at sentence boundary
  assertEquals(sanitized.endsWith("before travel.") || sanitized.endsWith("stock.") || sanitized.endsWith("physician and hospital blood bank."), true);
});

Deno.test("Remediation 3b: Genuine directory search response DOES append directory footer on MAX_TOKENS", () => {
  const cutOffFacilitySearch = `Here are verified blood banks in Pune:

1. **Sassoon General Hospital Blood Bank**
Address: Station Road, Pune 411001
Contact: 020-26128000

2. **KEM Hospital Blood Centre**
Address: Rasta Peth, Pune
Contact: 020-26217300

3. **Sahyadri Specialty Hospital Blood Bank**
Address: Karve Road, Pune
Contact: 020-67213000

4. **Poona Hospital Blood Bank**
Address: Sadashiv`;

  const sanitized = sanitizeGeneratedResponse(cutOffFacilitySearch, "MAX_TOKENS", "blood_bank_search");

  assertEquals(sanitized.includes("Showing top results"), true, "Genuine directory listing must receive exploration footer");
  assertEquals(sanitized.includes("[Directory](/directory)"), true);
  assertEquals(sanitized.endsWith("Sadashiv"), false, "Dangling partial address must be stripped");
});

Deno.test("Remediation 3c: Output-token budget headroom is increased to at least 2048 tokens in GeminiAdapter", async () => {
  let capturedBody: any = null;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = (_url, opts: any) => {
      capturedBody = JSON.parse(opts.body);
      return Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "response" }] }, finishReason: "STOP" }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    };

    const adapter = createAdapter("gemini");
    const priorKey = Deno.env.get("GEMINI_API_KEY");
    if (!priorKey) Deno.env.set("GEMINI_API_KEY", "test_key_dummy_12345");

    await adapter.call({
      systemPrompt: "test",
      userMessage: "test message",
      budget: { maxPromptTokens: 4000, maxCompletionTokens: 1200 },
    });

    assertExists(capturedBody);
    assertEquals(capturedBody.generationConfig?.maxOutputTokens >= 2048, true, "GeminiAdapter must allocate >= 2048 output tokens to account for thinking overhead");

    if (!priorKey) Deno.env.delete("GEMINI_API_KEY");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 4: Configurable Transport Retries
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Remediation 4a: Adapter allows disabling transport retries (0 retries on 503)", async () => {
  let fetchAttempts = 0;
  const originalFetch = globalThis.fetch;

  try {
    // Stub fetch to simulate HTTP 503
    globalThis.fetch = () => {
      fetchAttempts++;
      return Promise.resolve(
        new Response(JSON.stringify({ error: { code: 503, message: "High demand" } }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        })
      );
    };

    // Create adapter with transport retries explicitly disabled
    const adapter = createAdapter("gemini", {
      disableTransportRetry: true,
      maxRetries: 0,
      timeoutMs: 5000,
    });

    // Provide a dummy API key in env if absent
    const priorKey = Deno.env.get("GEMINI_API_KEY");
    if (!priorKey) Deno.env.set("GEMINI_API_KEY", "test_key_dummy_12345");

    const resp = await adapter.call({
      systemPrompt: "test",
      userMessage: "test message",
    });

    assertEquals(fetchAttempts, 1, "Must make exactly 1 network attempt with retries disabled");
    assertEquals(resp.status, "graceful_failure");
    assertEquals(resp.error?.code, "E004");
    assertEquals(resp.error?.retryable, true);

    if (!priorKey) Deno.env.delete("GEMINI_API_KEY");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("Remediation 4b: Adapter preserves default 1 retry on 503 when retries are enabled", async () => {
  let fetchAttempts = 0;
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = () => {
      fetchAttempts++;
      if (fetchAttempts === 1) {
        return Promise.resolve(
          new Response(JSON.stringify({ error: { code: 503, message: "Transient spike" } }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          })
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: { parts: [{ text: "Valid recovery response" }] },
                finishReason: "STOP",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    };

    // Default configuration with 1 retry (timeout shortened for unit test)
    const adapter = createAdapter("gemini", {
      maxRetries: 1,
      timeoutMs: 5000,
    });

    const priorKey = Deno.env.get("GEMINI_API_KEY");
    if (!priorKey) Deno.env.set("GEMINI_API_KEY", "test_key_dummy_12345");

    const resp = await adapter.call({
      systemPrompt: "test",
      userMessage: "test message",
    });

    assertEquals(fetchAttempts, 2, "Default behavior must retry once on 503");
    assertEquals(resp.status, "success");
    assertEquals(resp.text, "Valid recovery response");

    if (!priorKey) Deno.env.delete("GEMINI_API_KEY");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
