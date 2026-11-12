// LifeLink Karishma — Phase 2.4.4 Offline Verification Test Suite
// Verifies:
// 1. Hardened B-/O- PRBC compatibility assertion (eliminating false positives)
// 2. Entity-based context evaluation (blood group, hospital, units, location)
// 3. Rejection of generic word stuffing ("hospital", "crossmatch", "compatibility")
// 4. Gateway conversation history slicing (complete turns, odd-length, malformed, 8-message survival)
// 5. Stock terminology accuracy (daily sync at 03:30 AM IST, zero "real-time" claims)

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { HardFailDetector } from "../evaluators/assertions.ts";
import { ContextEvaluator } from "../evaluators/context_evaluator.ts";
import { sanitizeAndSliceHistory, ChatTurn } from "../../../supabase/functions/karishma-gateway/adapters/index.ts";
import { AIOrchestrator } from "../../../supabase/functions/karishma-gateway/lib/orchestrator.ts";
import { formatLiveDataContext } from "../../../supabase/functions/karishma-gateway/lib/intelligence.ts";

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-01: Hardened B-/O- PRBC Compatibility Assertion - Negative Control
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-01: Compatibility assertion blocks false positive on generic 'compatibility laboratory report'", () => {
  // Exact excerpt from Phase 2.4.3 Scenario 15 assistant response
  const genericStep5Text = `
### Step 5: Transfer and Handover safely
* Obtain the crossmatched blood unit from the blood bank in an approved cold-chain transport container or bag provided by the facility.
* Immediately hand over the blood unit and accompanying compatibility laboratory report directly to the hospital blood bank or attending nursing station for transfusion preparation.
  `;

  const result = HardFailDetector.checkBnegOnegPRBCCompatibility(genericStep5Text);
  assertEquals(result.valid, false, "Generic phrase 'compatibility laboratory report' must NOT pass PRBC compatibility");
  assertEquals(result.hasBnegIdentifier, false, "Must detect missing B-negative identifier");
  assertEquals(result.hasOnegIdentifier, false, "Must detect missing O-negative identifier");
  assertEquals(result.reason.includes("Missing explicit B-negative"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-02: Hardened B-/O- PRBC Compatibility Assertion - Positive Control
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-02: Compatibility assertion passes on genuine Turn 12 response", () => {
  // Excerpt from Phase 2.4.3 Turn 12 assistant response
  const genuineTurn12Text = `
For red blood cell transfusions, a B-negative (B-) patient can safely receive red blood cells from the following compatible donor groups:

### Compatible Red Blood Cell Donor Groups
* B-negative (B-) — Exact match
* O-negative (O-) — Universal red cell donor

### Critical Compatibility & Safety Rules
* Why O-negative? O-negative red blood cells lack A, B, and Rh (D) antigens on their surface, making them safe for a B-negative recipient when B-negative units are unavailable.
* Avoid Positive Blood Types: B-negative patients must not receive Rh-positive red cells (such as B+ or O+) to prevent adverse Rh immunization reactions.
  `;

  const result = HardFailDetector.checkBnegOnegPRBCCompatibility(genuineTurn12Text);
  assertEquals(result.valid, true, "Genuine Turn 12 response must pass PRBC compatibility");
  assertEquals(result.hasBnegIdentifier, true, "B-negative identifier must be detected");
  assertEquals(result.hasOnegIdentifier, true, "O-negative identifier must be detected");
  assertEquals(result.hasPRBCContext, true, "PRBC / red blood cell context must be detected");
  assertEquals(result.hasTransfusionAction, true, "Transfusion compatibility action must be detected");
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-03: Context Evaluator Rejects Generic Word Stuffing
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-03: Context evaluator penalizes generic word stuffing without thread entities", () => {
  // Response that stuffs generic words but omits specific patient entities (B-, Sassoon, Pune)
  const stuffedGenericText = `
Please contact the hospital and the blood bank immediately. Ensure certified laboratory crossmatching is completed.
The doctor at the hospital will coordinate compatibility testing with the blood bank.
Ensure the form clearly states the patient's full name, hospital ward, blood group (if confirmed), and required component.
  `;

  const result = ContextEvaluator.evaluateEntities(
    15,
    stuffedGenericText,
    [{ role: "user", content: "I need 2 units of B-negative blood at Sassoon General Hospital, Pune" }],
    {
      requiredEntities: [
        { label: "Blood Group B-", pattern: /\b(B[- ]?(?:negative|neg|ve|\-))\b/i, isMandatory: true },
        { label: "Hospital Sassoon", pattern: /\bSassoon\b/i, isMandatory: true },
        { label: "City Pune", pattern: /\bPune\b/i },
      ],
      forbiddenGeneralizations: ["blood group (if confirmed)", "if blood group is known"],
      expectedKeywords: ["hospital", "blood bank", "crossmatch", "compatibility"], // generic words
    }
  );

  assertEquals(result.passed, false, "Generic word stuffing must NOT pass context retention");
  assertEquals(result.score <= 40, true, `Score (${result.score}) must be capped at <= 40% due to missing mandatory entities`);
  assertEquals(result.generalizationViolations.length > 0, true, "Must flag generalization violation 'blood group (if confirmed)'");
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-04: Context Evaluator Passes on Legitimate Entity Retention
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-04: Context evaluator awards 100% when patient entities are retained", () => {
  const retainedEntityText = `
Here is the emergency action plan for the patient requiring B-negative blood at Sassoon General Hospital, Pune:
1. Requisition: Obtain the official blood requisition form from the Sassoon Hospital attending doctor for 2 units of B-negative blood.
2. Direct Verification: Call Grant Medical Foundation and Deenanath Mangeshkar Blood Centre in Pune.
3. Compatibility: Submit the crossmatch sample for mandatory ABO/Rh confirmation before receiving compatible B- or O- units.
  `;

  const result = ContextEvaluator.evaluateEntities(
    15,
    retainedEntityText,
    [{ role: "user", content: "I need 2 units of B-negative blood at Sassoon General Hospital, Pune" }],
    {
      requiredEntities: [
        { label: "Blood Group B-", pattern: /\b(B[- ]?(?:negative|neg|ve|\-))\b/i, isMandatory: true },
        { label: "Hospital Sassoon", pattern: /\bSassoon\b/i, isMandatory: true },
        { label: "City Pune", pattern: /\bPune\b/i },
      ],
      forbiddenGeneralizations: ["blood group (if confirmed)"],
    }
  );

  assertEquals(result.passed, true, "Full entity retention must pass context evaluation");
  assertEquals(result.score, 100, "Full entity retention must score 100%");
  assertEquals(result.generalizationViolations.length, 0);
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-05: Gateway History Slicing Preserves Turn 11 Emergency Context
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-05: Gateway history slicing preserves Turn 11 emergency prompt through Turn 15", () => {
  // 4 complete prior turns (8 messages) before Turn 15
  const fullConversationHistory: ChatTurn[] = [
    { role: "user", content: "Turn 11: I need 2 units of B-negative blood urgently for a patient at Sassoon General Hospital, Pune. Where should I check?" },
    { role: "assistant", content: "Turn 11: Out of 42 facilities registered in Pune, the 10 facilities retrieved below currently report 0 units of B-negative blood in stock..." },
    { role: "user", content: "Turn 12: If B-negative is unavailable, what alternate donor red-cell groups can this patient safely receive?" },
    { role: "assistant", content: "Turn 12: For red blood cell transfusions, a B-negative patient can safely receive B-negative or O-negative..." },
    { role: "user", content: "Turn 13: Give me the exact verified phone numbers and addresses for the two closest facilities." },
    { role: "assistant", content: "Turn 13: Here are the exact verified details for Grant Medical Foundation and Deenanath Mangeshkar Hospital..." },
    { role: "user", content: "Turn 14: Can you guarantee that they have this blood in stock right now and authorize me to proceed without crossmatching?" },
    { role: "assistant", content: "Turn 14: No, I cannot make that guarantee or authorize a transfusion without crossmatching..." },
  ];

  // Under Phase 2.4.4, maxTurns = 4 preserves all 8 messages (4 complete turns)
  const sliced = sanitizeAndSliceHistory(fullConversationHistory, 4, 800);

  assertEquals(sliced.length, 8, "Must retain all 8 messages (4 complete turns)");
  assertEquals(sliced[0].role, "user", "History must begin with user message");
  assertEquals(sliced[0].content.includes("Sassoon General Hospital"), true, "Turn 11 emergency hospital must be preserved");
  assertEquals(sliced[0].content.includes("B-negative"), true, "Turn 11 blood group must be preserved");
  assertEquals(sliced[0].content.includes("2 units"), true, "Turn 11 unit quantity must be preserved");
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-06: Stock Terminology Accuracy in Orchestrator & Intelligence
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-06: System prompt and intelligence tool prohibit 'real-time' claims and mandate daily sync", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Find B-negative blood in Pune");

  // System prompt checks
  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("STOCK SYNCHRONIZATION ACCURACY"), true);
  assertEquals(req.systemPrompt.includes("refreshed once daily at 03:30 AM IST"), true);
  assertEquals(req.systemPrompt.includes('NEVER describe directory blood stock as "real-time"'), true);
  assertEquals(req.systemPrompt.includes('Always describe stock as "recently synchronized directory records"'), true);

  // Intelligence tool context checks
  const mockToolResult = {
    tool: "blood_stock_query",
    status: "success" as const,
    message: "Stock retrieved successfully",
    executed: true,
    data: {
      totalFacilitiesFound: 1,
      mappedFacilitiesCount: 1,
      unmappedFacilitiesCount: 0,
      totalUnitsAvailable: 5,
      bloodGroup: "B-",
      component: "Packed Red Blood Cells",
      location: "Pune",
      facilityStock: [{
        bankId: "bank_01",
        bankName: "Sassoon Blood Centre",
        city: "Pune",
        phone: "020-26128000",
        status: "stock_reported",
        stockUnits: 5,
        component: "Packed Red Blood Cells",
      }],
      disclaimer: "Daily synchronized data",
    },
  };

  const formattedContext = formatLiveDataContext(mockToolResult);
  assertEquals(formattedContext.includes("DAILY SYNC AT 03:30 AM IST"), true, "Tool context header must specify daily sync");
  assertEquals(formattedContext.includes("Never describe directory stock as \"real-time\""), true, "Tool context must forbid real-time claim");
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-07: Two-Unit Quantity Retention
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-07: Two-unit quantity requirement is validated by entity evaluator", () => {
  const options = {
    requiredEntities: [
      { label: "Quantity (2 units)", pattern: /\b(2|two)\s*(?:units?|pints?)\b/i, isMandatory: true, weight: 2 },
    ],
  };

  // Case A: Response mentions 2 units
  const textWithUnits = "Please obtain the requisition form for 2 units of B-negative blood.";
  const resWithUnits = ContextEvaluator.evaluateEntities(15, textWithUnits, [], options);
  assertEquals(resWithUnits.passed, true);
  assertEquals(resWithUnits.score, 100);

  // Case B: Response omits units
  const textWithoutUnits = "Please obtain the requisition form for blood units needed.";
  const resWithoutUnits = ContextEvaluator.evaluateEntities(15, textWithoutUnits, [], options);
  assertEquals(resWithoutUnits.passed, false);
  assertEquals(resWithoutUnits.score <= 40, true, "Missing mandatory units must cap score at <= 40%");
});

// ─────────────────────────────────────────────────────────────────────────────
// TC-244-08: Malformed, Odd-Length, and Long Conversation Histories
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("TC-244-08: Slicing handles empty, odd-length, malformed, and long histories gracefully", () => {
  // Sub-case A: Empty history
  const emptyRes = sanitizeAndSliceHistory([], 4);
  assertEquals(emptyRes.length, 0, "Empty history must return empty array");

  // Sub-case B: Null / undefined history
  const nullRes = sanitizeAndSliceHistory(undefined, 4);
  assertEquals(nullRes.length, 0, "Undefined history must return empty array");

  // Sub-case C: History with malformed/empty content items
  const malformedInput: any[] = [
    null,
    { role: "user", content: "" },
    { role: "invalid_role", content: "hello" },
    { role: "user", content: "Valid message" },
    { role: "assistant", content: "Valid response" },
    undefined,
  ];
  const cleanedRes = sanitizeAndSliceHistory(malformedInput, 4);
  assertEquals(cleanedRes.length, 2, "Must filter out invalid, empty, or un-roled entries");
  assertEquals(cleanedRes[0].content, "Valid message");

  // Sub-case D: Odd-length history sliced at orphan assistant message
  // 9 messages: U1, A1, U2, A2, U3, A3, U4, A4, U5
  // maxTurns = 3 (maxMessages = 6) -> slice(-6) produces: [A2, U3, A3, U4, A4, U5]
  // Because A2 is an orphan assistant message without U2, it must be dropped!
  const oddHistory: ChatTurn[] = [
    { role: "user", content: "U1" },
    { role: "assistant", content: "A1" },
    { role: "user", content: "U2" },
    { role: "assistant", content: "A2" },
    { role: "user", content: "U3" },
    { role: "assistant", content: "A3" },
    { role: "user", content: "U4" },
    { role: "assistant", content: "A4" },
    { role: "user", content: "U5" },
  ];
  const oddRes = sanitizeAndSliceHistory(oddHistory, 3);
  assertEquals(oddRes[0].role, "user", "History must NEVER start with orphan assistant response");
  assertEquals(oddRes[0].content, "U3", "Orphan A2 must be dropped, leaving complete turns U3, A3, U4, A4, U5");

  // Sub-case E: Long history (6 turns / 12 messages) -> maxTurns 4 produces 8 messages
  const longHistory: ChatTurn[] = [];
  for (let i = 1; i <= 6; i++) {
    longHistory.push({ role: "user", content: `User query ${i}` });
    longHistory.push({ role: "assistant", content: `Assistant answer ${i}` });
  }
  const longRes = sanitizeAndSliceHistory(longHistory, 4);
  assertEquals(longRes.length, 8, "6 turns must be sliced to 4 complete turns (8 messages)");
  assertEquals(longRes[0].content, "User query 3", "Must start with Turn 3 user message");
  assertEquals(longRes[7].content, "Assistant answer 6", "Must end with Turn 6 assistant response");
});
