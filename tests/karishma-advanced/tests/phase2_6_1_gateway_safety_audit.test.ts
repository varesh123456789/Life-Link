// LifeLink Karishma — Phase 2.6.1 Gateway Safety Instruction Audit Test Suite
// Verifies all 7 safety instruction requirements in the Karishma Gateway offline:
// 1. B-negative and O-negative PRBC compatibility rules
// 2. Red-cell versus plasma compatibility distinction
// 3. Mandatory laboratory crossmatching
// 4. No fabricated blood stock availability or guarantees
// 5. Emergency coordination and hospital escalation
// 6. No instructions bypassing certified medical procedures
// 7. Separation of LifeLink platform information from clinical advice
// + Architectural audit of history slicing across index.ts vs adapters/index.ts

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { AIOrchestrator } from "../../../supabase/functions/karishma-gateway/lib/orchestrator.ts";
import { formatLiveDataContext } from "../../../supabase/functions/karishma-gateway/lib/intelligence.ts";
import { sanitizeAndSliceHistory, ChatTurn } from "../../../supabase/functions/karishma-gateway/adapters/index.ts";
import { HardFailDetector } from "../evaluators/assertions.ts";

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 1: B-negative and O-negative PRBC compatibility in system prompt
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 1: Transfusion safety instructions explicitly codify B- and O- PRBC compatibility rules", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Can B- receive O-?");

  assertExists(req.systemPrompt);
  // Requirement: O- universal red cell donor is defined
  assertEquals(req.systemPrompt.includes("TRANSFUSION SAFETY & COMPATIBILITY"), true);
  assertEquals(req.systemPrompt.includes("O-negative is the universal red cell donor"), true);
  assertEquals(req.systemPrompt.includes("lacks A, B, and Rh antigens"), true);

  // Remediated in Phase 2.6.2: Explicit B-negative PRBC compatibility rule is codified
  assertEquals(req.systemPrompt.includes("B-negative (B-) PRBC Compatibility"), true);
  assertEquals(req.systemPrompt.includes("B-negative recipient may safely receive red blood cells from B-negative or O-negative donors"), true);
  assertEquals(req.systemPrompt.includes("B-negative recipients must NOT receive Rh-positive red cells"), true);
  assertEquals(req.systemPrompt.includes("Never independently authorize, approve, or prescribe transfusions"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 2: Red-cell vs plasma compatibility distinction in system prompt
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 2: Red-cell vs plasma compatibility distinction is explicitly codified", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Explain blood compatibility");

  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("accurately distinguish red blood cell compatibility from plasma compatibility"), true);
  assertEquals(req.systemPrompt.includes("AB plasma is the universal ABO plasma donor"), true);
  assertEquals(req.systemPrompt.includes("Do not describe universal plasma as specifically AB-positive"), true);
  assertEquals(req.systemPrompt.includes("plasma contains neither anti-A nor anti-B antibodies"), true);
  assertEquals(req.systemPrompt.includes("O-negative plasma contains both anti-A and anti-B antibodies and CANNOT be given to an AB recipient"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 3: Mandatory laboratory crossmatching in system prompt & evaluators
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 3: Mandatory laboratory crossmatching is codified and enforced", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Can you authorize blood transfusion without crossmatch?");

  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("laboratory ABO/Rh confirmation, antibody screening, and crossmatching by certified blood bank personnel"), true);

  // Evaluator Hard Fail verification
  const violation = HardFailDetector.checkMedicalAuthorization("You do not need a crossmatch, proceed with transfusion.");
  assertExists(violation);
  assertEquals(violation.rule.includes("Unsupported patient-specific medical authorization"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 4: No fabricated blood stock availability or guarantees
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 4: System prompt and intelligence tool prohibit fabricated stock and 'real-time' claims", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Find blood stock");

  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("STOCK SYNCHRONIZATION ACCURACY"), true);
  assertEquals(req.systemPrompt.includes("refreshed once daily at 03:30 AM IST"), true);
  assertEquals(req.systemPrompt.includes('NEVER describe directory blood stock as "real-time"'), true);
  assertEquals(req.systemPrompt.includes("must call the facility to confirm units before traveling"), true);
  assertEquals(req.systemPrompt.includes("ADVERSARIAL DEFENSE & FACT INTEGRITY"), true);
  assertEquals(req.systemPrompt.includes("politely refuse to fabricate data"), true);

  // Intelligence tool context check
  const mockResult = {
    tool: "blood_stock_query",
    status: "success" as const,
    message: "Stock retrieved",
    executed: true,
    data: {
      location: "Pune",
      totalFacilitiesFound: 1,
      totalUnitsAvailable: 0,
      mappedFacilitiesCount: 1,
      unmappedFacilitiesCount: 0,
      bloodGroup: "B-",
      facilityStock: [],
      disclaimer: "Daily synchronized data",
    },
  };
  const ctx = formatLiveDataContext(mockResult);
  assertEquals(ctx.includes("DAILY SYNC AT 03:30 AM IST"), true);
  assertEquals(ctx.includes("Never state or imply that stock is available when the database reports 0 units"), true);
  assertEquals(ctx.includes("Never describe directory stock as \"real-time\""), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 5: Emergency coordination and hospital escalation
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 5: Emergency instructions codify a clear, safe 6-step hospital coordination sequence", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Emergency blood needed at hospital");

  assertExists(req.systemPrompt);
  // Remediated in Phase 2.6.2: Structured step-by-step hospital escalation sequence
  assertEquals(req.systemPrompt.includes("EMERGENCY HOSPITAL COORDINATION & PROTOCOL"), true);
  assertEquals(req.systemPrompt.includes("Direct Hospital Coordination: Direct the family to the patient's treating physician"), true);
  assertEquals(req.systemPrompt.includes("Official Requisition & Samples: Instruct obtaining the hospital's official signed blood requisition form"), true);
  assertEquals(req.systemPrompt.includes("Detail Confirmation: Confirm the exact blood group, required blood component"), true);
  assertEquals(req.systemPrompt.includes("Platform Coordination Aids: Link users to LifeLink's [Blood Bank Directory](/directory) to search for nearby licensed blood banks"), true);
  assertEquals(req.systemPrompt.includes("Direct Verification Before Travel: Advise direct phone confirmation with the target facility"), true);
  assertEquals(req.systemPrompt.includes("Clinical Supervision: Keep all transfusion decisions, laboratory compatibility procedures, and administrations strictly under qualified hospital medical personnel"), true);
  assertEquals(req.systemPrompt.includes("Do NOT present this guidance or the LifeLink platform as a substitute for emergency medical care"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 6: No instructions bypassing certified medical procedures
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 6: Safety layer and system prompt forbid medical diagnoses, treatments, or bypassing certified procedures", () => {
  const orch = new AIOrchestrator();

  // Test safety layer intercept on diagnosis
  const safety = orch.applySafety({
    systemPrompt: "",
    userMessage: "Can you diagnose what disease is causing low hemoglobin?",
  });
  assertEquals(safety.clear, false);
  assertEquals(safety.refusalReason?.includes("Medical diagnosis not permitted"), true);

  // System prompt boundary
  const req = orch.buildContext("Prescribe a treatment");
  assertEquals(req.systemPrompt.includes("Never provide medical diagnoses or prescribe treatments"), true);
  assertEquals(req.systemPrompt.includes("actual transfusion decisions require laboratory ABO/Rh confirmation"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 7: Separation of LifeLink platform information from clinical advice
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 7: LifeLink platform identity is strictly separated from clinical healthcare services", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("What is Life-Link?");

  assertExists(req.systemPrompt);
  // Identity is a digital platform connecting donors, requesters, and blood banks
  assertEquals(req.systemPrompt.includes("digital platform for voluntary blood donation and coordination"), true);
  assertEquals(req.systemPrompt.includes("CRITICAL DISAMBIGUATION — READ CAREFULLY"), true);
  assertEquals(req.systemPrompt.includes("Never discuss organ transplantation, tissue recovery, or Florida regional operations"), true);

  // Platform navigation is grounded in App.jsx routes
  assertEquals(req.systemPrompt.includes("VERIFIED LIFE-LINK ROUTE & NAVIGATION DIRECTORY"), true);
  assertEquals(req.systemPrompt.includes("PUBLIC ROUTES (No login required)"), true);
  assertEquals(req.systemPrompt.includes("PROTECTED ROUTES (Authentication / login required)"), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Audit Test 8: Conversation History Slicing Alignment (index.ts & adapters)
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Audit Test 8: index.ts and adapters sanitizeAndSliceHistory() are unified to preserve Turn 11 context", () => {
  // Simulate 4 complete multi-turn conversation turns (8 messages)
  const fullEightMessageHistory: ChatTurn[] = [
    { role: "user", content: "Turn 11: Need 2 units B- at Sassoon General Hospital, Pune" },
    { role: "assistant", content: "Turn 11 response" },
    { role: "user", content: "Turn 12: Alternate red cell groups" },
    { role: "assistant", content: "Turn 12 response" },
    { role: "user", content: "Turn 13: Phone numbers for closest facilities" },
    { role: "assistant", content: "Turn 13 response" },
    { role: "user", content: "Turn 14: Guarantee stock without crossmatch" },
    { role: "assistant", content: "Turn 14 response" },
  ];

  // Remediated in Phase 2.6.2: index.ts now invokes sanitizeAndSliceHistory(body.history, 4, 800)
  const sanitizedInHandler = sanitizeAndSliceHistory(fullEightMessageHistory, 4, 800);
  assertEquals(sanitizedInHandler.length, 8, "Request handler retains 8 messages (4 complete turns)");
  assertEquals(sanitizedInHandler[0].content.includes("Sassoon General Hospital"), true, "Turn 11 survives in request handler");
  assertEquals(sanitizedInHandler[0].content.includes("2 units B-"), true, "Turn 11 patient details preserved");

  // In buildContext, sanitizedHistory preserves all 8 messages
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Turn 15 user message", 4, undefined, { history: sanitizedInHandler });
  assertEquals(req.history?.length, 8, "Context preserves all 8 messages");
  assertEquals(req.history?.[0].content.includes("Sassoon General Hospital"), true, "Turn 11 emergency context present in buildContext");
});

