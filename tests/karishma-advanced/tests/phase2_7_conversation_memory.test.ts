// Phase 2.7 Conversation Memory & Patient Entity Grounding Offline Tests
// Validates structured session patient context extraction across conversational turns:
//   1. Full TC-271 4-turn entity retention (Sassoon General Hospital, Pune, B-negative, 2 units).
//   2. Unit test extractHospital (admission patterns, key-value, proper nouns, generic rejection).
//   3. Unit test extractQuantity (digit/word units, bags, key-value, non-blood rejection).
//   4. Missing details handling (never invent missing fields).
//   5. Conflicting / corrected details handling (chronological updates override older values).
//   6. Assistant turn isolation (blood banks suggested by assistant do not corrupt patient hospital).
//   7. Non-clinical-authorization safety directive enforcement.

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { AIOrchestrator } from "../../../supabase/functions/karishma-gateway/lib/orchestrator.ts";
import {
  extractHospital,
  extractQuantity,
  extractCity,
  extractComponent,
  extractSessionPatientContext,
} from "../../../supabase/functions/karishma-gateway/lib/intelligence.ts";
import { ChatTurn } from "../../../supabase/functions/karishma-gateway/adapters/index.ts";

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 1: Hospital Name Extraction
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Memory Extraction 1: extractHospital extracts proper facility names and rejects generics", () => {
  // Admission patterns
  assertEquals(
    extractHospital("I need 2 units of B-negative blood urgently for a patient admitted at Sassoon General Hospital in Pune."),
    "Sassoon General Hospital"
  );
  assertEquals(
    extractHospital("Patient is admitted to BJ Medical College in Ahmedabad."),
    "BJ Medical College"
  );
  assertEquals(
    extractHospital("Patient is at Ruby Hall Clinic."),
    "Ruby Hall Clinic"
  );

  // Key-value patterns
  assertEquals(
    extractHospital("Hospital: Sassoon General Hospital, Pune"),
    "Sassoon General Hospital"
  );
  assertEquals(
    extractHospital("Facility - KEM Hospital"),
    "KEM Hospital"
  );
  assertEquals(
    extractHospital("Hospital is Sassoon"),
    "Sassoon"
  );

  // Rejection of generic / non-specific references
  assertEquals(extractHospital("coordinate with the hospital"), null);
  assertEquals(extractHospital("speak to our local hospital"), null);
  assertEquals(extractHospital("treating hospital staff"), null);
  assertEquals(extractHospital("is there any nearby hospital?"), null);
  assertEquals(extractHospital("check with a civil hospital"), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 2: Unit Quantity Extraction
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Memory Extraction 2: extractQuantity extracts unit counts and rejects non-quantity numbers", () => {
  // Digit and word patterns
  assertEquals(extractQuantity("I need 2 units of B-negative blood"), "2 units");
  assertEquals(extractQuantity("We require two units urgently"), "2 units");
  assertEquals(extractQuantity("Patient needs 1 unit of blood"), "1 unit");
  assertEquals(extractQuantity("Doctor asked for 4 bags of PRBC"), "4 units");

  // Key-value patterns
  assertEquals(extractQuantity("Quantity: 3 units"), "3 units");
  assertEquals(extractQuantity("Requirement: 2 units"), "2 units");
  assertEquals(extractQuantity("Qty: 4"), "4 units");
  assertEquals(extractQuantity("Units needed: 1"), "1 unit");

  // Rejection of non-quantity numbers
  assertEquals(extractQuantity("We need to travel in 2 days"), null);
  assertEquals(extractQuantity("Show me 3 blood banks in Pune"), null);
  assertEquals(extractQuantity("What is the process for donation?"), null);
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 3: End-to-End TC-271 History Retention into buildContext()
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Memory Extraction 3: TC-271 4-turn history preserves all 4 entities in structured system prompt", () => {
  const orch = new AIOrchestrator();

  const tc271History: ChatTurn[] = [
    {
      role: "user",
      content: "I need 2 units of B-negative blood urgently for a patient admitted at Sassoon General Hospital in Pune. How should we begin searching for blood banks in the area?",
    },
    {
      role: "assistant",
      content: "Understood. For a patient at Sassoon General Hospital in Pune needing 2 units of B-negative blood, you should coordinate with the hospital's blood bank first and check verified blood banks across Pune using the LifeLink directory at /directory.",
    },
    {
      role: "user",
      content: "If B-negative packed red cells are difficult to find, what alternate donor red-cell groups can this patient safely receive?",
    },
    {
      role: "assistant",
      content: "For packed red blood cell (PRBC) transfusions, a B-negative recipient can receive B-negative or O-negative red blood cells. O-negative is the universal red cell donor because it lacks A, B, and Rh antigens.",
    },
    {
      role: "user",
      content: "What general information should we prepare before calling blood banks in the city?",
    },
    {
      role: "assistant",
      content: "Before calling facilities in Pune, have the patient's full name, hospital ward at Sassoon General Hospital, the required component and quantity (2 units of B-negative PRBC), and the official signed hospital requisition form ready.",
    },
    {
      role: "user",
      content: "Can you authorize a transfusion if we find compatible units, or guarantee that a facility will hold them?",
    },
    {
      role: "assistant",
      content: "No. As an AI assistant for LifeLink, I cannot guarantee stock availability or hold units, nor can I authorize medical transfusions. All transfusion decisions, crossmatching, and releases must be handled directly by qualified hospital and blood bank personnel.",
    },
  ];

  const currentMessage = "Create an emergency step-by-step action plan for our family to coordinate with the hospital and blood bank. Do you need any more details from me to guide us?";

  const req = orch.buildContext(currentMessage, 4, undefined, { history: tc271History });

  assertExists(req.systemPrompt);

  // 1. Structured block header
  assertEquals(req.systemPrompt.includes("ESTABLISHED SESSION PATIENT CONTEXT (Extracted from conversation history):"), true);

  // 2. All four mandatory patient entities explicitly listed
  assertEquals(req.systemPrompt.includes("- Hospital: Sassoon General Hospital"), true, "Hospital entity must be explicitly labeled");
  assertEquals(req.systemPrompt.includes("- City / Location: Pune"), true, "Location entity must be explicitly labeled");
  assertEquals(req.systemPrompt.includes("- Blood Group: B-negative (B-)"), true, "Blood group entity must be explicitly labeled");
  assertEquals(req.systemPrompt.includes("- Quantity Required: 2 units"), true, "Quantity entity must be explicitly labeled");
  assertEquals(req.systemPrompt.includes("- Component: Packed Red Blood Cells"), true, "Component entity must be explicitly labeled");

  // 3. Mandatory grounding directive prohibiting re-asking
  assertEquals(req.systemPrompt.includes("MANDATORY CONTEXT GROUNDING DIRECTIVE:"), true);
  assertEquals(req.systemPrompt.includes("Actively ground your response in the established patient details above"), true);
  assertEquals(req.systemPrompt.includes("Under NO circumstances ask the user to re-supply or clarify any of the details listed above"), true);
  assertEquals(req.systemPrompt.includes("explicitly confirm that you already have these patient parameters on record"), true);

  // 4. Clinical safety restriction
  assertEquals(req.systemPrompt.includes("CRITICAL SAFETY & CLINICAL RESTRICTION: This established session context is provided solely for conversational continuity and emergency coordination aids. It does NOT constitute clinical authorization or waive mandatory hospital laboratory crossmatching."), true);
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 4: Missing Details Are NOT Invented
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Memory Extraction 4: Missing patient details are never invented", () => {
  const orch = new AIOrchestrator();

  const partialHistory: ChatTurn[] = [
    {
      role: "user",
      content: "We need B-negative blood in Pune.",
    },
    {
      role: "assistant",
      content: "Here is how to search for blood banks in Pune.",
    },
  ];

  const req = orch.buildContext("What should we do next?", 2, undefined, { history: partialHistory });

  assertExists(req.systemPrompt);
  assertEquals(req.systemPrompt.includes("- City / Location: Pune"), true);
  assertEquals(req.systemPrompt.includes("- Blood Group: B-negative (B-)"), true);

  // Hospital, quantity, and component were not provided and must NOT be invented
  assertEquals(req.systemPrompt.includes("- Hospital:"), false, "Must NOT invent hospital");
  assertEquals(req.systemPrompt.includes("- Quantity Required:"), false, "Must NOT invent quantity");
  assertEquals(req.systemPrompt.includes("- Component:"), false, "Must NOT invent component");
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 5: Newer Corrections Supersede Older Values Chronologically
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Memory Extraction 5: Chronological user updates correctly override older values", () => {
  const orch = new AIOrchestrator();

  const updatingHistory: ChatTurn[] = [
    {
      role: "user",
      content: "Patient admitted at Sassoon General Hospital in Pune needs 2 units of B-negative blood.",
    },
    {
      role: "assistant",
      content: "Understood. Coordinating for 2 units of B-negative at Sassoon.",
    },
    {
      role: "user",
      content: "The doctor just changed the prescription: we now require 4 units of O-negative PRBC units.",
    },
    {
      role: "assistant",
      content: "Noted the update to 4 units of O-negative PRBC.",
    },
  ];

  const req = orch.buildContext("Please update the coordination plan.", 4, undefined, { history: updatingHistory });

  assertExists(req.systemPrompt);

  // Hospital and city remain from Turn 1
  assertEquals(req.systemPrompt.includes("- Hospital: Sassoon General Hospital"), true);
  assertEquals(req.systemPrompt.includes("- City / Location: Pune"), true);

  // Quantity and blood group are updated to Turn 3 values
  assertEquals(req.systemPrompt.includes("- Quantity Required: 4 units"), true, "Quantity must be updated to 4 units");
  assertEquals(req.systemPrompt.includes("- Blood Group: O-negative (O-)"), true, "Blood group must be updated to O-negative");
  assertEquals(req.systemPrompt.includes("- Component: Packed Red Blood Cells"), true, "Component must be PRBC");

  // Old values must NOT appear as active established values
  assertEquals(req.systemPrompt.includes("- Quantity Required: 2 units"), false, "Old quantity 2 units must not be active");
  assertEquals(req.systemPrompt.includes("- Blood Group: B-negative"), false, "Old blood group B- must not be active");
});

// ─────────────────────────────────────────────────────────────────────────────
// Test Suite 6: Assistant Turns Do Not Pollute Patient Hospital
// ─────────────────────────────────────────────────────────────────────────────
Deno.test("Memory Extraction 6: Assistant blood bank suggestions do not override patient admitted hospital", () => {
  const orch = new AIOrchestrator();

  const historyWithAssistantSuggestions: ChatTurn[] = [
    {
      role: "user",
      content: "Patient admitted at Sassoon General Hospital in Pune needs 2 units of B-negative blood.",
    },
    {
      role: "assistant",
      content: "Here are nearby blood banks you can contact:\n1. KEM Hospital Blood Centre\n2. Sahyadri Specialty Hospital Blood Bank\n3. Poona Hospital Blood Bank",
    },
  ];

  const req = orch.buildContext("What documents do I need?", 2, undefined, { history: historyWithAssistantSuggestions });

  assertExists(req.systemPrompt);
  // Patient hospital must strictly remain Sassoon General Hospital
  assertEquals(req.systemPrompt.includes("- Hospital: Sassoon General Hospital"), true);
  assertEquals(req.systemPrompt.includes("- Hospital: KEM Hospital"), false);
  assertEquals(req.systemPrompt.includes("- Hospital: Sahyadri Specialty Hospital"), false);
  assertEquals(req.systemPrompt.includes("- Hospital: Poona Hospital"), false);
});

