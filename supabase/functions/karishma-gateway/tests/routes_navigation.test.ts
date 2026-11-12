// Karishma Route Knowledge & Tool Dispatch Unit Test Suite
// Verifies Phase 1 navigation knowledge, route integrity against App.jsx, and tool dispatch preparation.

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { SITE_ROUTES, getRouteKnowledgePrompt } from "../lib/routes.ts";
import { ALLOWED_TOOLS, ALLOWED_TOOL_NAMES, validateToolCall, dispatchTool } from "../lib/tools.ts";
import { AIOrchestrator } from "../lib/orchestrator.ts";

// 1. Route integrity against App.jsx
Deno.test("Navigation Test 1: All App.jsx routes are registered and verified", () => {
  const registeredPaths = new Set(SITE_ROUTES.map((r) => r.path));

  // Verified routes from App.jsx
  const expectedPaths = [
    "/",
    "/directory",
    "/blood-camps",
    "/pledge",
    "/pledge/certificate/:certificateNumber",
    "/login",
    "/register",
    "/dashboard/donor",
    "/dashboard/requester",
    "/dashboard/organizer",
    "/dashboard/super-admin",
    "/privacy",
    "/terms",
  ];

  for (const expected of expectedPaths) {
    assertEquals(registeredPaths.has(expected), true, `Route ${expected} must be registered in SITE_ROUTES`);
  }
  assertEquals(SITE_ROUTES.length, 13);
  console.log("[NAV TEST 1] All 13 App.jsx routes verified in SITE_ROUTES.");
});

// 2. Public vs Protected route classification
Deno.test("Navigation Test 2: Public vs Protected classification matches App.jsx", () => {
  const publicPaths = SITE_ROUTES.filter((r) => r.access === "public").map((r) => r.path);
  const protectedPaths = SITE_ROUTES.filter((r) => r.access === "protected").map((r) => r.path);

  assertEquals(publicPaths.includes("/directory"), true);
  assertEquals(publicPaths.includes("/blood-camps"), true);
  assertEquals(publicPaths.includes("/pledge"), true);
  assertEquals(publicPaths.includes("/login"), true);
  assertEquals(publicPaths.includes("/register"), true);
  assertEquals(publicPaths.includes("/privacy"), true);
  assertEquals(publicPaths.includes("/terms"), true);

  assertEquals(protectedPaths.includes("/dashboard/donor"), true);
  assertEquals(protectedPaths.includes("/dashboard/requester"), true);
  assertEquals(protectedPaths.includes("/dashboard/organizer"), true);
  assertEquals(protectedPaths.includes("/dashboard/super-admin"), true);

  // Check roles
  const donorRoute = SITE_ROUTES.find((r) => r.path === "/dashboard/donor");
  assertEquals(donorRoute?.requiredRole, "donor");

  const requesterRoute = SITE_ROUTES.find((r) => r.path === "/dashboard/requester");
  assertEquals(requesterRoute?.requiredRole, "requester");

  console.log("[NAV TEST 2] Access levels and role requirements verified.");
});

// 3. Navigation knowledge prompt generation
Deno.test("Navigation Test 3: getRouteKnowledgePrompt produces valid markdown with routes and rules", () => {
  const prompt = getRouteKnowledgePrompt();
  assertExists(prompt);

  // Verify critical instructions
  assertEquals(prompt.includes("VERIFIED LIFE-LINK ROUTE & NAVIGATION DIRECTORY"), true);
  assertEquals(prompt.includes("PUBLIC ROUTES (No login required)"), true);
  assertEquals(prompt.includes("PROTECTED ROUTES (Authentication / login required)"), true);
  assertEquals(prompt.includes("`/directory`"), true);
  assertEquals(prompt.includes("`/blood-camps`"), true);
  assertEquals(prompt.includes("`/dashboard/donor`"), true);
  assertEquals(prompt.includes("`/dashboard/requester`"), true);
  assertEquals(prompt.includes("Requires authentication; login as"), true);

  console.log("[NAV TEST 3] Navigation knowledge prompt generation verified.");
});

// 4. System prompt integration in buildContext
Deno.test("Navigation Test 4: AIOrchestrator includes route knowledge in system prompt", () => {
  const orch = new AIOrchestrator();
  const req = orch.buildContext("Where can I find blood banks?", 3);

  assertEquals(req.systemPrompt.includes("VERIFIED LIFE-LINK ROUTE & NAVIGATION DIRECTORY"), true);
  assertEquals(req.systemPrompt.includes("`/directory`"), true);
  assertEquals(req.systemPrompt.includes("`/blood-camps`"), true);
  assertEquals(req.systemPrompt.includes("STRICT NAVIGATION INSTRUCTIONS"), true);

  console.log("[NAV TEST 4] Route directory successfully injected into AI orchestrator context.");
});

// 5. Tool allowlisting & validation
Deno.test("Navigation Test 5: Tool allowlisting and argument validation", () => {
  // Allowed tools
  assertEquals(ALLOWED_TOOL_NAMES.has("blood_bank_search"), true);
  assertEquals(ALLOWED_TOOL_NAMES.has("blood_camps_list"), true);
  assertEquals(ALLOWED_TOOL_NAMES.has("blood_camps_info"), true);

  // Unallowed tool
  assertEquals(ALLOWED_TOOL_NAMES.has("execute_raw_sql"), false);
  assertEquals(validateToolCall("execute_raw_sql", {}).valid, false);

  // Valid tool call
  const validCall = validateToolCall("blood_bank_search", { city: "Pune" });
  assertEquals(validCall.valid, true);

  // Invalid arguments (array instead of object)
  const invalidArgs = validateToolCall("blood_bank_search", ["invalid"]);
  assertEquals(invalidArgs.valid, false);

  console.log("[NAV TEST 5] Tool allowlisting and validation verified.");
});

// 6. Tool dispatch execution contract
Deno.test("Navigation Test 6: Tool dispatcher executes valid tools safely and rejects invalid tools", async () => {
  // Reject unallowed tool
  const rejected = await dispatchTool("unauthorized_tool_xyz", {});
  assertEquals(rejected.status, "rejected");
  assertEquals(rejected.executed, false);

  // Validate dispatch result structure on allowed tool
  const result = await dispatchTool("blood_bank_search", { city: "Pune" });
  assertEquals(result.tool, "blood_bank_search");
  assertEquals(typeof result.executed, "boolean");
  assertEquals(typeof result.message, "string");

  console.log("[NAV TEST 6] Tool dispatch contract and safe execution verified.");
});
