// Test Suite: Karishma Answer Quality & Disambiguation
// Focus areas:
// 1. "What is Life-Link?"
// 2. "What is Karishma?"
// 3. "What can you help me with?"
// 4. "Tell me about blood donation eligibility."
//
// Verifies:
// - No unrelated Florida / organ-transplant LifeLink content
// - Concise answer guidance (1-3 short paragraphs or bullets)
// - Readable markdown formatting
// - No fabricated Life-Link facts

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { AIOrchestrator } from "../lib/orchestrator.ts";
import { resolveIntent, formatStaticKnowledgeFallbackResponse } from "../lib/intelligence.ts";

Deno.test("Answer Quality 1: System prompt establishes Life-Link blood platform persona", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("What is Life-Link?");

  assertExists(req.systemPrompt);
  // Verify blood donation platform identity
  assertEquals(req.systemPrompt.includes("dedicated AI assistant for Life-Link"), true);
  assertEquals(req.systemPrompt.includes("voluntary blood donation"), true);

  // Verify explicit disambiguation forbidding Florida / organ transplant foundation
  assertEquals(req.systemPrompt.includes("LifeLink Foundation"), true);
  assertEquals(req.systemPrompt.includes("Florida/Georgia"), true);
  assertEquals(req.systemPrompt.includes("organ transplantation"), true);
  assertEquals(req.systemPrompt.includes("Never discuss organ transplantation, tissue recovery, or Florida regional operations"), true);

  console.log("[TEST 1 PASSED] Life-Link blood donation persona & strict Florida/transplant disambiguation verified.");
});

Deno.test("Answer Quality 2: What is Karishma query sets clean assistant scope", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("What is Karishma?");

  assertEquals(req.systemPrompt.includes("You are Karishma, the dedicated AI assistant for Life-Link"), true);
  assertEquals(req.budget?.maxCompletionTokens, 1200); // Expanded generation cap avoiding cutoff
  console.log("[TEST 2 PASSED] Karishma identity verified with 1200 token interactive generation cap.");
});

Deno.test("Answer Quality 3: What can you help me with covers platform features", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("What can you help me with?");

  assertEquals(req.systemPrompt.includes("searching blood bank directories and stock availability"), true);
  assertEquals(req.systemPrompt.includes("pledging voluntary blood donations"), true);
  assertEquals(req.systemPrompt.includes("coordinating blood requests"), true);
  assertEquals(req.systemPrompt.includes("discovering blood donation camps"), true);
  console.log("[TEST 3 PASSED] Core feature scope verified.");
});

Deno.test("Answer Quality 4: Blood donation eligibility maintains medical safety boundary", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Tell me about blood donation eligibility.");

  // General donor standards allowed, medical diagnoses strictly forbidden
  assertEquals(req.systemPrompt.includes("general blood donation eligibility standards"), true);
  assertEquals(req.systemPrompt.includes("Never provide medical diagnoses or prescribe treatments"), true);
  assertEquals(req.systemPrompt.includes("Advise consulting healthcare professionals or local emergency services"), true);
  console.log("[TEST 4 PASSED] Blood donation eligibility guidelines maintain safety boundary.");
});

Deno.test("Answer Quality 5: Conciseness, anti-hallucination, and count honesty enforced", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Tell me everything");

  assertEquals(req.systemPrompt.includes("For simple or identity questions, respond in 1–3 short paragraphs or a few concise bullet points"), true);
  assertEquals(req.systemPrompt.includes("Do NOT produce lengthy essays or unneeded filler"), true);
  assertEquals(req.systemPrompt.includes("state clearly that you do not have sufficient information in your current records rather than inventing details"), true);
  assertEquals(req.systemPrompt.includes("HONEST COUNTS: Distinguish between total matching records in the database and the records actually retrieved and displayed"), true);
  console.log("[TEST 5 PASSED] Conciseness, 1-3 paragraphs, and anti-hallucination rules enforced.");
});

Deno.test("Answer Quality 6: sanitizeGeneratedResponse strips trailing dangling list items", async () => {
  const { sanitizeGeneratedResponse } = await import("../adapters/index.ts");
  const truncatedText = `Here are verified blood banks in Pune:\n\n1. **Bank A**\nAddress: Main road\nContact: 12345\n\n2. **Bank B**\nAddress: Station road\nContact: 67890\n\n3.`;
  const sanitized = sanitizeGeneratedResponse(truncatedText);
  assertEquals(sanitized.endsWith("3."), false);
  assertEquals(sanitized.includes("Contact: 67890"), true);
  assertEquals(sanitized.includes("\n3."), false);
  console.log("[TEST 6 PASSED] Trailing dangling list marker successfully stripped.");
});

Deno.test("Answer Quality 7: sanitizeGeneratedResponse handles MAX_TOKENS finishReason cleanly", async () => {
  const { sanitizeGeneratedResponse } = await import("../adapters/index.ts");
  const cutOffText = `Here are verified blood banks in Pune:\n\n1. **Bank A**\nAddress: Main road\nContact: 12345\n\n2. **Bank B**\nAddress: Stat`;
  const sanitized = sanitizeGeneratedResponse(cutOffText, "MAX_TOKENS");
  assertEquals(sanitized.endsWith("Stat"), false);
  assertEquals(sanitized.includes("Showing top results"), true);
  console.log("[TEST 7 PASSED] MAX_TOKENS truncation safely scrubbed and paginated.");
});

Deno.test("Answer Quality 8: Topic shift from AB- blood stock to 'how to register for a camp' isolates intent & safety", () => {
  const history = [
    { role: "user" as const, content: "Hi I want ab - blood in pune show me banks with units for that" },
    {
      role: "assistant" as const,
      content:
        "Here are the latest daily-synchronized stock records for AB-negative (AB-) in Pune.\n\nClarification Needed: Your request mentions \"AB- blood\" but does not specify the required component (e.g., Packed Red Blood Cells, Fresh Frozen Plasma, Platelets).",
    },
  ];

  const resolved = resolveIntent("how to register for a camp", history);
  assertEquals(resolved.type, "static_rag");
  assertEquals(resolved.toolName, undefined);

  const orch = new AIOrchestrator();
  const req = orch.buildContext("how to register for a camp", 3, undefined, { history });
  assertEquals(req.systemPrompt.includes("TOPIC ISOLATION DIRECTIVE"), true);
  assertEquals(req.systemPrompt.includes("MANDATORY CONTEXT GROUNDING DIRECTIVE"), false);
  assertEquals(orch.applySafety(req).clear, true);
  assertEquals(orch.applySafety({ systemPrompt: "test", userMessage: "how to register for camp" }).clear, true);

  const deterministic = formatStaticKnowledgeFallbackResponse("how to register for a camp", null);
  assertExists(deterministic);
  assertEquals(deterministic!.includes("/blood-camps"), true);
  assertEquals(deterministic!.includes("Register for Camp"), true);
});

Deno.test("Answer Quality 9: Genuine stock follow-up after AB- Pune ('what about mumbai?') inherits AB- without leaking assistant PRBC", () => {
  const history = [
    { role: "user" as const, content: "Hi I want ab - blood in pune show me banks with units for that" },
    {
      role: "assistant" as const,
      content:
        "Clarification Needed: Your request mentions \"AB- blood\" but does not specify the required component (e.g., Packed Red Blood Cells, Fresh Frozen Plasma, Platelets).",
    },
  ];

  const resolved = resolveIntent("what about mumbai?", history);
  assertEquals(resolved.type, "stock");
  assertEquals(resolved.toolName, "blood_stock_query");
  assertEquals(resolved.toolArgs?.city, "Mumbai");
  assertEquals(resolved.toolArgs?.blood_group, "AB-");
  assertEquals(resolved.toolArgs?.component, undefined);
});

Deno.test("Answer Quality 10: Genuine component follow-up ('only platelets') inherits Pune & AB- stock", () => {
  const history = [
    { role: "user" as const, content: "Hi I want ab - blood in pune show me banks with units for that" },
    {
      role: "assistant" as const,
      content:
        "Clarification Needed: Specify component (e.g., Packed Red Blood Cells, Fresh Frozen Plasma, Platelets).",
    },
  ];

  const resolved = resolveIntent("only platelets", history);
  assertEquals(resolved.type, "stock");
  assertEquals(resolved.toolName, "blood_stock_query");
  assertEquals(resolved.toolArgs?.city, "Pune");
  assertEquals(resolved.toolArgs?.blood_group, "AB-");
  assertEquals(resolved.toolArgs?.component, "Platelets");
});

Deno.test("Answer Quality 11: Switching from AB- stock to 'upcoming blood camps in pune' routes to blood_camps_list", () => {
  const history = [
    { role: "user" as const, content: "Hi I want ab - blood in pune show me banks with units for that" },
    { role: "assistant" as const, content: "Here are stock records in Pune..." },
  ];

  const resolved = resolveIntent("upcoming blood camps in pune", history);
  assertEquals(resolved.type, "camps");
  assertEquals(resolved.toolName, "blood_camps_list");
  assertEquals(resolved.toolArgs?.city, "Pune");
});

Deno.test("Answer Quality 12: Switching from directory search to 'how to register for a camp' does NOT hijack into blood_bank_search", () => {
  const history = [
    { role: "user" as const, content: "Find all verified blood banks in Pune" },
    { role: "assistant" as const, content: "Here are verified blood banks in Pune..." },
  ];

  const resolved = resolveIntent("how to register for a camp", history);
  assertEquals(resolved.type, "static_rag");
  assertEquals(resolved.toolName, undefined);
});

Deno.test("Answer Quality 13: Typo auto-correction resolves 'banks in mumbaio' to Mumbai", () => {
  const resolved = resolveIntent("banks in mumbaio");
  assertEquals(resolved.type, "directory");
  assertEquals(resolved.toolName, "blood_bank_search");
  assertEquals(resolved.toolArgs?.city, "Mumbai");
  assertEquals(resolved.toolArgs?._typo_corrected_from, "mumbaio");
});

Deno.test("Answer Quality 14: Typo auto-correction resolves 'need b+ blood in mumbaio' to Mumbai stock query", () => {
  const resolved = resolveIntent("need b+ blood in mumbaio");
  assertEquals(resolved.type, "stock");
  assertEquals(resolved.toolName, "blood_stock_query");
  assertEquals(resolved.toolArgs?.city, "Mumbai");
  assertEquals(resolved.toolArgs?.blood_group, "B+");
  assertEquals(resolved.toolArgs?._typo_corrected_from, "mumbaio");
});

Deno.test("Answer Quality 15: Multi-word state query does not leak partial state token as city and educational comparison stays static_rag", () => {
  const tnResolved = resolveIntent("blood banks in Tamil Nadu");
  assertEquals(tnResolved.type, "directory");
  assertEquals(tnResolved.toolName, "blood_bank_search");
  assertEquals(tnResolved.toolArgs?.state, "Tamil Nadu");
  assertEquals(tnResolved.toolArgs?.city, undefined);

  const eduResolved = resolveIntent("What is the difference between PRBC and FFP?");
  assertEquals(eduResolved.type, "static_rag");
  assertEquals(eduResolved.toolName, undefined);

  const nonDomainFallback = formatStaticKnowledgeFallbackResponse("tell me a random joke about pizza");
  assertEquals(nonDomainFallback, null);
});

Deno.test("Answer Quality 16: Nationwide tier-2/3 cities, districts, and state postal codes extract cleanly without prepositions", () => {
  const chhindwara = resolveIntent("Chhindwara MP banks");
  assertEquals(chhindwara.type, "directory");
  assertEquals(chhindwara.toolName, "blood_bank_search");
  assertEquals(chhindwara.toolArgs?.city, "Chhindwara");
  assertEquals(chhindwara.toolArgs?.state, "Madhya Pradesh");

  const lowercaseChh = resolveIntent("chhindwara, mp blood banks");
  assertEquals(lowercaseChh.toolArgs?.city, "Chhindwara");
  assertEquals(lowercaseChh.toolArgs?.state, "Madhya Pradesh");

  const lucknowUp = resolveIntent("O+ stock in Lucknow UP");
  assertEquals(lucknowUp.type, "stock");
  assertEquals(lucknowUp.toolArgs?.city, "Lucknow");
  assertEquals(lucknowUp.toolArgs?.state, "Uttar Pradesh");
  assertEquals(lucknowUp.toolArgs?.blood_group, "O+");
});

Deno.test("Answer Quality 17: Valid Indian districts are never fuzzy-corrupted to bigger metro cities", () => {
  const satna = resolveIntent("blood banks in Satna");
  assertEquals(satna.toolArgs?.city, "Satna");
  assertEquals(satna.toolArgs?._typo_corrected_from, undefined);

  const nagaur = resolveIntent("nagaur blood banks");
  assertEquals(nagaur.toolArgs?.city, "Nagaur");
  assertEquals(nagaur.toolArgs?._typo_corrected_from, undefined);

  const amarwara = resolveIntent("Amarwara district blood bank");
  assertEquals(amarwara.toolArgs?.city, "Amarwara");
});

Deno.test("Answer Quality 18: Ambiguous English words and measurement units never false-trigger state postal codes", () => {
  const orBlood = resolveIntent("need B+ or O+ blood in pune");
  assertEquals(orBlood.toolArgs?.state, undefined);
  assertEquals(orBlood.toolArgs?.city, "Pune");

  const signUp = resolveIntent("how to sign up for blood donation");
  assertEquals(signUp.type, "static_rag");
  assertEquals(signUp.extractedParams.state, undefined);

  const mlVolume = resolveIntent("how much is 350 ml blood donation");
  assertEquals(mlVolume.type, "static_rag");
  assertEquals(mlVolume.extractedParams.state, undefined);
});

Deno.test("Answer Quality 19: Newly whitelisted towns/districts extract cleanly while Hinglish words stay guarded", () => {
  const unaStock = resolveIntent("una a+ blood stock");
  assertEquals(unaStock.toolArgs?.city, "Una");

  const diuStock = resolveIntent("diu blood banks");
  assertEquals(diuStock.toolArgs?.city, "Diu");

  const abuRoad = resolveIntent("abu road blood banks");
  assertEquals(abuRoad.toolArgs?.city, "Abu Road");

  const miraRoad = resolveIntent("mira road o+ blood");
  assertEquals(miraRoad.toolArgs?.city, "Mira Road");

  const s24 = resolveIntent("south 24 parganas blood banks");
  assertEquals(s24.toolArgs?.city, "South 24 Parganas");

  const southAndaman = resolveIntent("south andaman blood stock");
  assertEquals(southAndaman.toolArgs?.city, "South Andaman");

  // "agar" in Hinglish prose without preposition must NOT falsely match Agar or fuzzy-snap to Agra
  const hinglishAgar = resolveIntent("agar donor ko bukhar ho to blood de sakte hai kya");
  assertEquals(hinglishAgar.extractedParams.city, undefined);

  // Explicit spatial preposition "in agar" must resolve to Agar (not Agra)
  const explicitAgar = resolveIntent("blood bank in agar");
  assertEquals(explicitAgar.toolArgs?.city, "Agar");
});
