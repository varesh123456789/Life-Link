// Karishma Text-RAG MVP Test Suite
// Focus areas:
// 1. embedding generation (768 dimensions)
// 2. successful retrieval
// 3. no-result retrieval
// 4. relevance threshold filtering
// 5. citation propagation
// 6. grounded answer behavior
// 7. fallback when RAG is unavailable
//
// Rules:
// - Do NOT test using real secrets in committed files
// - Secret-safe: mock and isolated testing only

import { assertEquals, assertExists } from "https://deno.land/std@0.224.0/testing/asserts.ts";
import { generateQueryEmbedding, createAdapter } from "../adapters/index.ts";
import {
  AIOrchestrator,
  retrieveKnowledge,
  RAGRetrievalResult,
} from "../lib/orchestrator.ts";

// 1. Embedding generation
Deno.test("RAG Test 1: Embedding generation produces 768 dimensions", async () => {
  const embedding = await generateQueryEmbedding("What is Life-Link?");
  assertExists(embedding);
  assertEquals(Array.isArray(embedding), true);
  assertEquals(embedding.length, 768);

  // Check vector values are numbers and bounded
  const allNumbers = embedding.every((v) => typeof v === "number" && !isNaN(v));
  assertEquals(allNumbers, true);
  console.log("[RAG TEST 1] Embedding generation verified: 768 dimensions, valid floating points.");
});

// 2. Successful retrieval with mock Supabase RPC
Deno.test("RAG Test 2: Successful retrieval maps chunks and citations", async () => {
  const mockChunks = [
    {
      id: "chunk-1",
      source_id: "src-dossier-1",
      chunk_text: "Life-Link connects blood donors, requesters, and blood banks across India.",
      chunk_index: 2,
      metadata: {
        section: "SECTION 1 — PROJECT OVERVIEW",
        source_title: "Life-Link Project Knowledge Dossier",
        authority: "official_dossier",
      },
      similarity: 0.88,
    },
    {
      id: "chunk-2",
      source_id: "src-dossier-1",
      chunk_text: "Blood banks use an atomic staging buffer for zero-downtime stock promotion.",
      chunk_index: 10,
      metadata: {
        section: "SECTION 9 — DATABASE",
        source_title: "Life-Link Project Knowledge Dossier",
        authority: "official_dossier",
      },
      similarity: 0.79,
    },
  ];

  const mockSupabase = {
    rpc: async (fnName: string, params: any) => {
      assertEquals(fnName, "match_ai_knowledge_chunks");
      assertEquals(params.match_count <= 10, true);
      assertEquals(params.match_threshold, 0.65);
      return { data: mockChunks, error: null };
    },
  };

  const dummyVector = new Array(768).fill(0.01);
  const result = await retrieveKnowledge("How does blood stock update?", {
    matchThreshold: 0.65,
    matchCount: 4,
    supabaseClient: mockSupabase,
    customEmbedding: dummyVector,
  });

  assertEquals(result.isSufficient, true);
  assertEquals(result.chunks.length, 2);
  assertEquals(result.citations.length, 2);

  // Validate citation details
  assertEquals(result.citations[0].sourceId, "src-dossier-1");
  assertEquals(result.citations[0].section, "SECTION 1 — PROJECT OVERVIEW");
  assertEquals(result.citations[0].chunkIndex, 2);
  assertEquals(result.citations[1].section, "SECTION 9 — DATABASE");

  // Validate grounding text content
  assertEquals(result.groundingPrompt.includes("APPROVED LIFE-LINK KNOWLEDGE BASE CONTEXT"), true);
  assertEquals(result.groundingPrompt.includes("Life-Link connects blood donors"), true);
  console.log("[RAG TEST 2] Successful retrieval verified: chunks parsed, citations created, context formatted.");
});

// 3. No-result retrieval (insufficient knowledge)
Deno.test("RAG Test 3: No-result retrieval sets insufficient knowledge flag", async () => {
  const mockSupabase = {
    rpc: async () => {
      // Return 0 matches (all below threshold)
      return { data: [], error: null };
    },
  };

  const dummyVector = new Array(768).fill(0.01);
  const result = await retrieveKnowledge("What is the capital of France?", {
    matchThreshold: 0.70,
    supabaseClient: mockSupabase,
    customEmbedding: dummyVector,
  });

  assertEquals(result.isSufficient, false);
  assertEquals(result.chunks.length, 0);
  assertEquals(result.citations.length, 0);
  assertEquals(result.groundingPrompt, "INSUFFICIENT_KNOWLEDGE");
  console.log("[RAG TEST 3] No-result retrieval verified: marked as INSUFFICIENT_KNOWLEDGE without fabrication.");
});

// 4. Relevance threshold filtering
Deno.test("RAG Test 4: Relevance threshold filtering propagates to database RPC", async () => {
  let passedThreshold = 0;
  let passedCount = 0;

  const mockSupabase = {
    rpc: async (_fnName: string, params: any) => {
      passedThreshold = params.match_threshold;
      passedCount = params.match_count;
      return { data: [], error: null };
    },
  };

  const dummyVector = new Array(768).fill(0.01);
  await retrieveKnowledge("test query", {
    matchThreshold: 0.75,
    matchCount: 3,
    supabaseClient: mockSupabase,
    customEmbedding: dummyVector,
  });

  assertEquals(passedThreshold, 0.75);
  assertEquals(passedCount, 3);
  console.log("[RAG TEST 4] Relevance threshold filtering verified: threshold parameter strictly respected.");
});

// 5. Citation propagation through Orchestrator
Deno.test("RAG Test 5: Citation propagation from request to response", async () => {
  const orch = new AIOrchestrator();
  const testCitations = [
    {
      sourceId: "src-100",
      title: "Life-Link Project Knowledge Dossier",
      authority: "official_dossier",
      section: "SECTION 4 — USERS AND ROLES",
      chunkIndex: 5,
    },
  ];

  const req = orch.buildContext("Tell me about donor roles");
  req.citations = testCitations;

  const resp = await orch.route(req);
  assertExists(resp.citations);
  assertEquals(resp.citations.length, 1);
  assertEquals(resp.citations[0].section, "SECTION 4 — USERS AND ROLES");
  assertEquals(resp.citations[0].sourceId, "src-100");
  console.log("[RAG TEST 5] Citation propagation verified: citations preserved through orchestrator response.");
});

// 6. Grounded answer behavior with sufficient vs insufficient context
Deno.test("RAG Test 6: Grounded context behavior in system prompt", () => {
  const orch = new AIOrchestrator();

  // Case A: Sufficient context
  const mockSufficientRAG: RAGRetrievalResult = {
    chunks: [
      {
        id: "c-1",
        source_id: "s-1",
        chunk_text: "Only Super Admins can verify blood donation camps.",
        chunk_index: 4,
        metadata: { section: "SECTION 4" },
        similarity: 0.9,
      },
    ],
    citations: [{ sourceId: "s-1", title: "Dossier", section: "SECTION 4", chunkIndex: 4 }],
    groundingPrompt: "APPROVED LIFE-LINK KNOWLEDGE BASE CONTEXT:\nOnly Super Admins can verify blood donation camps.",
    isSufficient: true,
  };

  const reqSufficient = orch.buildContext("Who verifies camps?", 3, mockSufficientRAG);
  assertEquals(reqSufficient.systemPrompt.includes("APPROVED LIFE-LINK KNOWLEDGE BASE CONTEXT"), true);
  assertEquals(reqSufficient.systemPrompt.includes("Only Super Admins can verify"), true);
  assertEquals(reqSufficient.citations?.length, 1);

  // Case B: Insufficient context (no relevant matches)
  const mockInsufficientRAG: RAGRetrievalResult = {
    chunks: [],
    citations: [],
    groundingPrompt: "INSUFFICIENT_KNOWLEDGE",
    isSufficient: false,
  };

  const reqInsufficient = orch.buildContext("How do I cook pasta?", 3, mockInsufficientRAG);
  assertEquals(reqInsufficient.systemPrompt.includes("NOTICE: The user's query was checked against the approved Life-Link project knowledge dossier"), true);
  assertEquals(reqInsufficient.systemPrompt.includes("You MUST state clearly to the user that the approved Life-Link project knowledge does not contain enough information"), true);
  assertEquals(reqInsufficient.systemPrompt.includes("Do NOT invent an answer"), true);
  assertEquals(reqInsufficient.citations?.length, 0);
  console.log("[RAG TEST 6] Grounded answer behavior verified: system prompt enforces grounding and forbids fabrication.");
});

// 7. Fallback when RAG is unavailable (database error or connection failure)
Deno.test("RAG Test 7: Graceful fallback when RAG is unavailable or fails", async () => {
  // Simulate database throwing an unhandled network error
  const failingSupabase = {
    rpc: async () => {
      throw new Error("Connection to Supabase timed out");
    },
  };

  const dummyVector = new Array(768).fill(0.01);
  const ragResult = await retrieveKnowledge("What are the blood groups?", {
    supabaseClient: failingSupabase,
    customEmbedding: dummyVector,
  });

  // Verify RAG gracefully handles error without crashing
  assertEquals(ragResult.isSufficient, false);
  assertEquals(ragResult.chunks.length, 0);
  assertEquals(ragResult.citations.length, 0);

  // Orchestrator continues normally
  const orch = new AIOrchestrator();
  const req = orch.buildContext("What are the blood groups?", 3, ragResult);
  const resp = await orch.route(req);

  assertExists(resp.text);
  assertEquals(resp.status, "success");
  console.log("[RAG TEST 7] Fallback verified: RAG failure degrades gracefully to standard safe response.");
});
