// Phase 2.7 & 2.8 Rate Limit Diagnostics & Multi-Provider Fallback Test Suite
// Validates:
// 1. Diagnostics: Gemini, Groq, OpenRouter rate-limit & quota parsing
// 2. CooldownManager: In-memory & multi-instance tracking, TTL expiration, earliest retry calculation
// 3. Fallback Chain:
//    - Gemini 429 -> Groq Success
//    - Gemini 429 -> Groq 429 -> OpenRouter Success
//    - All Providers Exhausted -> Truthful earliest retry time & directory link
//    - Cooldown Skip: Bypassing cooling-down providers on subsequent requests

import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  parseGeminiRateLimitError,
  parseGroqRateLimitError,
  parseOpenRouterRateLimitError,
} from "../../../supabase/functions/karishma-gateway/adapters/index.ts";
import { CooldownManager } from "../../../supabase/functions/karishma-gateway/lib/cooldown.ts";
import { AIOrchestrator } from "../../../supabase/functions/karishma-gateway/lib/orchestrator.ts";

Deno.test("Diagnostics 1: Gemini Daily Quota Limit (RPD / RESOURCE_EXHAUSTED)", () => {
  const geminiDailyQuotaPayload = JSON.stringify({
    error: {
      code: 429,
      message: "Resource has been exhausted (e.g. check quota).",
      status: "RESOURCE_EXHAUSTED",
      details: [
        {
          "@type": "type.googleapis.com/google.rpc.ErrorInfo",
          reason: "RATE_LIMIT_EXCEEDED",
          domain: "googleapis.com",
          metadata: {
            service: "generativelanguage.googleapis.com",
            quota_metric: "generativelanguage.googleapis.com/generate_content_free_tier_requests",
            quota_limit: "GenerateRequestsPerDayPerProjectPerModel-FreeTier",
            quota_limit_value: "20",
          },
        },
        {
          "@type": "type.googleapis.com/google.rpc.RetryInfo",
          retryDelay: "61416s",
        },
      ],
    },
  });

  const result = parseGeminiRateLimitError(geminiDailyQuotaPayload);
  assertEquals(result.limitType, "daily_quota");
  assertEquals(result.retryAfterSeconds, 61416);
  assertMatch(result.userMessage, /daily assistant quota has been reached/i);
  assertMatch(result.userMessage, /available again in about 18 hours/i);
  assertMatch(result.userMessage, /\/directory/i);
});

Deno.test("Diagnostics 2: Groq RPM Rate Limit and Header Parsing", () => {
  const groqMsg = JSON.stringify({
    error: {
      message: "Rate limit reached for model `llama-3.3-70b-versatile` on requests per minute (RPM): Limit 30, Used 30. Please try again in 14.5s.",
      type: "tokens",
      code: "rate_limit_exceeded",
    },
  });
  const headers = new Headers({
    "retry-after": "15",
    "x-ratelimit-reset-requests": "14.5s",
  });

  const result = parseGroqRateLimitError(groqMsg, headers);
  assertEquals(result.limitType, "rpm");
  assertEquals(result.retryAfterSeconds, 15);
  assertMatch(result.userMessage, /about 15 seconds/i);
});

Deno.test("Diagnostics 3: OpenRouter Rate Limit and Epoch Header Parsing", () => {
  const openRouterMsg = JSON.stringify({
    error: {
      code: 429,
      message: "Provider rate limit exceeded",
    },
  });
  // Simulate reset epoch 45 seconds in the future
  const resetEpoch = Math.floor(Date.now() / 1000) + 45;
  const headers = new Headers({
    "x-ratelimit-reset": String(resetEpoch),
  });

  const result = parseOpenRouterRateLimitError(openRouterMsg, headers);
  assertEquals(result.limitType, "rpm");
  assertEquals(typeof result.retryAfterSeconds, "number");
  assertMatch(result.userMessage, /about (44|45|46) seconds/i);
});

Deno.test("Diagnostics 4: CooldownManager tracks state and computes earliest retry", async () => {
  CooldownManager.clearAllCooldowns();
  const cm = new CooldownManager();

  // Set cooldowns for gemini (60s) and groq (30s)
  await cm.setProviderCooldown("gemini", 60, "Gemini RPM limit", false);
  await cm.setProviderCooldown("groq", 30, "Groq RPM limit", false);

  const geminiAvail = await cm.isProviderAvailable("gemini");
  const groqAvail = await cm.isProviderAvailable("groq");
  const openrouterAvail = await cm.isProviderAvailable("openrouter");

  assertEquals(geminiAvail, false);
  assertEquals(groqAvail, false);
  assertEquals(openrouterAvail, true);

  const earliest = await cm.getEarliestRetrySeconds(["gemini", "groq", "openrouter"]);
  assertEquals(typeof earliest, "number");
  // Earliest should be close to 30 seconds (from groq)
  assertEquals(earliest! <= 30 && earliest! >= 28, true);

  // Clear groq and verify availability
  await cm.clearProviderCooldown("groq");
  const groqCleared = await cm.isProviderAvailable("groq");
  assertEquals(groqCleared, true);
});

Deno.test("Fallback Chain 1: Gemini 429 -> Groq Success (Primary Fallback)", async () => {
  CooldownManager.clearAllCooldowns();
  const orch = new AIOrchestrator({ primary: "gemini", fallbackOrder: ["gemini", "groq", "openrouter"] });

  // Mock Gemini returning 429
  (orch as any).adapters.set("gemini", {
    call: async () => ({
      text: "Daily quota exhausted",
      providerUsed: "gemini",
      model: "gemini-2.5-flash",
      status: "graceful_failure" as const,
      error: {
        code: "E004",
        message: "Gemini 429 rate limit exceeded",
        limitType: "daily_quota" as const,
        retryAfterSeconds: 3600,
        retryable: true,
      },
    }),
    stream: async () => {},
  });

  // Mock Groq succeeding
  (orch as any).adapters.set("groq", {
    call: async () => ({
      text: "Verified blood banks in Pune: AFMC Blood Center (Contact: 020-26306000).",
      providerUsed: "groq",
      model: "llama-3.3-70b-versatile",
      status: "success" as const,
    }),
    stream: async () => {},
  });

  const req = orch.buildContext("Find blood banks in Pune");
  const response = await orch.route(req);

  assertEquals(response.status, "success");
  assertEquals(response.providerUsed, "groq");
  assertEquals(response.fallback_occurred, true);
  assertMatch(response.text, /AFMC Blood Center/);
});

Deno.test("Fallback Chain 2: Gemini 429 -> Groq 429 -> OpenRouter Success (Secondary Fallback)", async () => {
  CooldownManager.clearAllCooldowns();
  const orch = new AIOrchestrator({ primary: "gemini", fallbackOrder: ["gemini", "groq", "openrouter"] });

  // Gemini fails 429
  (orch as any).adapters.set("gemini", {
    call: async () => ({
      text: "Gemini 429",
      providerUsed: "gemini",
      model: "gemini-2.5-flash",
      status: "graceful_failure" as const,
      error: { code: "E004", message: "Gemini 429", limitType: "daily_quota" as const, retryAfterSeconds: 7200, retryable: true },
    }),
    stream: async () => {},
  });

  // Groq fails 429
  (orch as any).adapters.set("groq", {
    call: async () => ({
      text: "Groq 429",
      providerUsed: "groq",
      model: "llama-3.3-70b-versatile",
      status: "graceful_failure" as const,
      error: { code: "E004", message: "Groq 429", limitType: "rpm" as const, retryAfterSeconds: 45, retryable: true },
    }),
    stream: async () => {},
  });

  // OpenRouter succeeds
  (orch as any).adapters.set("openrouter", {
    call: async () => ({
      text: "Response from OpenRouter: Voluntary blood donation is available at Pune District Blood Bank.",
      providerUsed: "openrouter",
      model: "meta-llama/llama-3.3-70b-instruct:free",
      status: "success" as const,
    }),
    stream: async () => {},
  });

  const req = orch.buildContext("Find blood banks in Pune");
  const response = await orch.route(req);

  assertEquals(response.status, "success");
  assertEquals(response.providerUsed, "openrouter");
  assertEquals(response.fallback_occurred, true);
  assertMatch(response.text, /Pune District Blood Bank/);
});

Deno.test("Fallback Chain 3: All Providers Exhausted -> Truthful Earliest Reset Time & Directory Guide", async () => {
  CooldownManager.clearAllCooldowns();
  const orch = new AIOrchestrator({ primary: "gemini", fallbackOrder: ["gemini", "groq", "openrouter"] });

  // All 3 providers return 429
  (orch as any).adapters.set("gemini", {
    call: async () => ({
      text: "Gemini 429",
      providerUsed: "gemini",
      status: "graceful_failure" as const,
      error: { code: "E004", message: "Gemini 429", limitType: "daily_quota" as const, retryAfterSeconds: 3600, retryable: true },
    }),
    stream: async () => {},
  });

  (orch as any).adapters.set("groq", {
    call: async () => ({
      text: "Groq 429",
      providerUsed: "groq",
      status: "graceful_failure" as const,
      error: { code: "E004", message: "Groq 429", limitType: "rpm" as const, retryAfterSeconds: 120, retryable: true },
    }),
    stream: async () => {},
  });

  (orch as any).adapters.set("openrouter", {
    call: async () => ({
      text: "OpenRouter 429",
      providerUsed: "openrouter",
      status: "graceful_failure" as const,
      error: { code: "E004", message: "OpenRouter 429", limitType: "rpm" as const, retryAfterSeconds: 60, retryable: true },
    }),
    stream: async () => {},
  });

  const req = orch.buildContext("Need O-negative units urgently in Mumbai");
  const response = await orch.route(req);

  assertEquals(response.status, "graceful_failure");
  assertEquals(response.providerUsed, "none");
  assertEquals(response.error?.code, "ALL_PROVIDERS_EXHAUSTED");
  // Minimum retry delay is from OpenRouter (60s)
  assertEquals(typeof response.earliest_retry_seconds, "number");
  assertEquals(response.earliest_retry_seconds! <= 60, true);
  assertMatch(response.text, /maximum capacity across all providers/i);
  assertMatch(response.text, /\/directory/i);
});

Deno.test("Fallback Chain 4: Subsequent Request Skips Cooling-Down Providers Directly", async () => {
  CooldownManager.clearAllCooldowns();
  const orch = new AIOrchestrator({ primary: "gemini", fallbackOrder: ["gemini", "groq", "openrouter"] });

  // Mark gemini in cooldown in the orchestrator's CooldownManager
  await orch.getCooldownManager().setProviderCooldown("gemini", 1800, "Gemini quota exhausted", true);

  let geminiCalled = false;
  let groqCalled = false;

  (orch as any).adapters.set("gemini", {
    call: async () => {
      geminiCalled = true;
      return { text: "Should not be called", providerUsed: "gemini", status: "success" as const };
    },
    stream: async () => {},
  });

  (orch as any).adapters.set("groq", {
    call: async () => {
      groqCalled = true;
      return { text: "Groq responded directly without waiting for Gemini", providerUsed: "groq", status: "success" as const };
    },
    stream: async () => {},
  });

  const req = orch.buildContext("Hello");
  const response = await orch.route(req);

  // Gemini must NOT have been called because it is cooling down!
  assertEquals(geminiCalled, false);
  assertEquals(groqCalled, true);
  assertEquals(response.providerUsed, "groq");
  assertEquals(response.fallback_occurred, true);
});

Deno.test("Gateway Throttle: Per-Client Debounce and CORS Preflight Isolation", async () => {
  const clientRequests = new Map<string, number>();

  const checkRateLimit = (ip: string, method: string) => {
    if (method === "OPTIONS") return { status: 204 };
    const now = Date.now();
    const last = clientRequests.get(ip) || 0;
    if (now - last < 500) {
      return { status: 429, message: "Please wait a moment before sending another message." };
    }
    clientRequests.set(ip, now);
    return { status: 200, message: "OK" };
  };

  // 1. Browser sends CORS OPTIONS preflight
  const preflight = checkRateLimit("client_1", "OPTIONS");
  assertEquals(preflight.status, 204);

  // 2. Browser immediately follows up with POST (e.g. 10ms later)
  const firstPost = checkRateLimit("client_1", "POST");
  assertEquals(firstPost.status, 200); // MUST succeed, NOT be blocked by OPTIONS!

  // 3. User spams another POST within 100ms
  const spamPost = checkRateLimit("client_1", "POST");
  assertEquals(spamPost.status, 429);
  assertEquals(spamPost.message, "Please wait a moment before sending another message.");

  // 4. A different client sends a request immediately (should NOT be blocked by client_1)
  const client2Post = checkRateLimit("client_2", "POST");
  assertEquals(client2Post.status, 200);
});

