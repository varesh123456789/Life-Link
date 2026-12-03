// Phase 1 & 2 — Secure Supabase Edge Function AI gateway
// Conventions verified from send-pledge-certificate/index.ts: Deno serve, CORS, env get, JSON errors, no secret exposure.
// Multi-provider fallback chain: Gemini -> Groq -> OpenRouter with distributed multi-instance cooldowns.

import { AIOrchestrator, retrieveKnowledge } from "./lib/orchestrator.ts";
import { NormalizedRequest, ChatTurn, sanitizeAndSliceHistory } from "./adapters/index.ts";
import { validateToolCall, dispatchTool, verifyProvenanceReceipt, ProvenancePayload } from "./lib/tools.ts";
import { resolveIntent, formatLiveDataContext, formatDirectVerifiedToolResponse, formatStaticKnowledgeFallbackResponse, isResponseGroundedInToolResult } from "./lib/intelligence.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info, x-supabase-client",
};

interface ChatRequest {
  message?: string;
  history?: ChatTurn[];
  thread_id?: string | null;
  intent_hint?: string;
  force_live_only?: boolean;
  requested_tool?: string;
  tool_args?: Record<string, unknown>;
  provenance_receipts?: string[];
}

Deno.serve(async (req: Request): Promise<Response> => {
  // 1. Immediately handle CORS preflight without touching rate-limit tracking
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed", code: "E001" }),
      { status: 405, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }

  // 2. Client-specific rate-limit protection (per-client sliding window)
  // Extracts client identifier from IP / Authorization token to avoid cross-user and preflight choking
  const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
                   req.headers.get("cf-connecting-ip") ||
                   req.headers.get("x-real-ip") ||
                   "client";
  const authHeader = req.headers.get("Authorization") || "";
  const clientKey = authHeader.length > 20
    ? `${clientIp}_${authHeader.slice(-16)}`
    : clientIp;

  const clientRequests: Map<string, number> = (globalThis as any).__karishmaClientReqs || new Map();
  (globalThis as any).__karishmaClientReqs = clientRequests;

  const now = Date.now();
  const lastClientReq = clientRequests.get(clientKey) || 0;

  // Enforce a sensible 500ms debounce between consecutive POSTs from the SAME client (anti-spam / double-click)
  if (now - lastClientReq < 500) {
    const friendlyMsg = "Please wait a moment before sending another message.";
    return new Response(
      JSON.stringify({
        status: "graceful_failure",
        text: friendlyMsg,
        error: { code: "E004", message: friendlyMsg, retryable: true },
      }),
      { status: 429, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
    );
  }
  clientRequests.set(clientKey, now);

  // Periodic pruning of inactive client keys
  if (clientRequests.size > 500) {
    for (const [k, time] of clientRequests.entries()) {
      if (now - time > 60_000) clientRequests.delete(k);
    }
  }

  const correlationId = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;

  try {
    console.error("[KARISHMA_GATEWAY][entry] handler-start");
    const body = (await req.json()) as ChatRequest;

    const msgRaw = body.message;
    if (typeof msgRaw !== "string") {
      return new Response(JSON.stringify({ status: "graceful_failure", error: { code: "E007", message: "Invalid message type.", retryable: false } }), { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }
    const msg = msgRaw.trim();
    if (!msg || msg.length > 4000) {
      return new Response(JSON.stringify({ status: "graceful_failure", error: { code: "E007", message: "Invalid message: must be non-empty and <= 4000 chars.", retryable: false } }), { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }
    const bodySize = JSON.stringify(body).length;
    if (bodySize > 10000) {
      return new Response(JSON.stringify({ status: "graceful_failure", error: { code: "E007", message: "Payload too large.", retryable: false } }), { status: 413, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }
    const msgSanitized = msg.replace(/\s+/g, " ").trim();

    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ status: "refusal", error: { code: "E001", message: "Missing or invalid Authorization header.", retryable: false } }), { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }
    const token = authHeader.replace("Bearer ", "").trim();
    const supabaseUrl = Deno.env.get("SUPABASE_URL") || Deno.env.get("VITE_SUPABASE_URL") || "";
    const supabaseAnon = Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("VITE_SUPABASE_ANON_KEY") || "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";

    if (!token || token.length < 10) {
      return new Response(JSON.stringify({ status: "refusal", error: { code: "E001", message: "Invalid token.", retryable: false } }), { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }
    if (!supabaseUrl || !supabaseAnon) {
      return new Response(JSON.stringify({ status: "graceful_failure", error: { code: "E001", message: "Auth service unavailable.", retryable: true } }), { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }

    let user = null;
    let userRole = "public";
    let supabaseClient: any = null;

    let isAnonToken = false;
    if (token === supabaseAnon) {
      isAnonToken = true;
    } else {
      try {
        const parts = token.split(".");
        if (parts.length === 3) {
          const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
          const payload = JSON.parse(atob(base64));
          if (payload.role === "anon" && (payload.ref === "mnyogjtdcmjeslbnvbsg" || payload.iss === "supabase")) {
            isAnonToken = true;
          }
        }
      } catch (_) {}
    }

    try {
      const { createClient } = await import("jsr:@supabase/supabase-js@2");
      // Use service role if available for DB cooldown management, otherwise anon client
      supabaseClient = createClient(supabaseUrl, supabaseServiceKey || supabaseAnon, {
        auth: { autoRefreshToken: false, persistSession: false },
      });

      if (isAnonToken) {
        user = null;
        userRole = "public";
      } else {
        const { data: { user: authUser }, error } = await supabaseClient.auth.getUser(token);
        if (error || !authUser) {
          console.error(`[KARISHMA_GATEWAY][correlation=${correlationId}] auth-fail`);
          return new Response(JSON.stringify({ status: "refusal", error: { code: "E001", message: "Invalid or expired token.", retryable: false } }), { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
        }
        user = authUser;
        userRole = authUser.app_metadata?.role || authUser.user_metadata?.role || "donor";
      }
    } catch (e) {
      console.error(`[KARISHMA_GATEWAY][correlation=${correlationId}] auth-fail`);
      return new Response(JSON.stringify({ status: "refusal", error: { code: "E001", message: "Invalid or expired token.", retryable: false } }), { status: 401, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
    }

    console.log(`[KARISHMA_GATEWAY][correlation=${correlationId}] Request received. Auth present: ${user ? "user" : "anon"}.`);

    const sanitizedHistory: ChatTurn[] = sanitizeAndSliceHistory(body.history, 4, 1200);

    // Verify any incoming cryptographic provenance receipts from earlier turns
    let verifiedReceipt: ProvenancePayload | null = null;
    if (Array.isArray(body.provenance_receipts) && body.provenance_receipts.length > 0) {
      for (const token of body.provenance_receipts) {
        const v = await verifyProvenanceReceipt(token, {
          threadId: body.thread_id,
          userId: user?.id || clientKey,
        });
        if (v.valid && v.payload) {
          verifiedReceipt = v.payload;
          break;
        }
      }
    }

    const requestedTool = (body as any).requested_tool || null;
    let toolDispatchResult: any = null;

    if (requestedTool && typeof requestedTool === "string") {
      const args = (body as any).tool_args || {};
      const validation = validateToolCall(requestedTool, args);
      if (!validation.valid) {
        return new Response(JSON.stringify({ status: "refusal", error: { code: "E009", message: validation.error || "Tool not permitted.", retryable: false } }), { status: 400, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
      }
      toolDispatchResult = await dispatchTool(
        requestedTool,
        { ...args, _thread_id: body.thread_id, _user_id: user?.id || clientKey },
        supabaseClient
      );
    } else {
      const resolved = resolveIntent(msgSanitized, sanitizedHistory, verifiedReceipt);
      if (resolved.type === "provenance_verified" || resolved.type === "provenance_unverified") {
        toolDispatchResult = {
          tool: resolved.type,
          status: "success",
          message: resolved.type === "provenance_verified" ? "Cryptographic provenance verified" : "Provenance unverified",
          data: resolved.provenanceData || null,
          executed: true,
        };
      } else if (resolved.toolName) {
        toolDispatchResult = await dispatchTool(
          resolved.toolName,
          { ...resolved.toolArgs, _thread_id: body.thread_id, _user_id: user?.id || clientKey },
          supabaseClient
        );
      }
    }

    const FAST_DETERMINISTIC_TOOLS = new Set([
      "blood_bank_search",
      "blood_stock_query",
      "blood_camps_list",
    ]);
    const isAnalyticalOrReasoningQuery =
      /\b(why|explain|difference|compare|compatible|compatib|safe\s+to|should\s+i|recommend|which\s+(?:should|one|three)|alternative|interchange)\b/i.test(
        msgSanitized,
      );

    let result: any;
    const fastDirectText =
      toolDispatchResult?.executed &&
      toolDispatchResult.data &&
      FAST_DETERMINISTIC_TOOLS.has(toolDispatchResult.tool) &&
      !isAnalyticalOrReasoningQuery
        ? formatDirectVerifiedToolResponse(toolDispatchResult)
        : null;

    if (fastDirectText) {
      result = {
        status: "success",
        text: fastDirectText,
        providerUsed: "lifelink-verified-db",
        model: "deterministic-formatter",
        fallbackOccurred: false,
        earliestRetrySeconds: null,
        tokenUsage: null,
        citations: [],
        error: undefined,
        confirmation_required: null,
      };
    } else {
      const orch = new AIOrchestrator(
        { primary: "gemini", fallbackOrder: ["gemini", "groq", "openrouter"] },
        supabaseClient
      );

      let liveDataContext: string | undefined = undefined;
      if (toolDispatchResult && toolDispatchResult.executed) {
        liveDataContext = formatLiveDataContext(toolDispatchResult);
      }
      // Skip heavyweight static project RAG chunks when live database tool results already answer the query,
      // keeping prompt tokens lean and avoiding free-tier TPM rate limits on fallback LLMs.
      const ragResult = liveDataContext
        ? undefined
        : await retrieveKnowledge(msgSanitized, { supabaseClient });

      const normalized = orch.buildContext(msgSanitized, 3, ragResult, {
        history: sanitizedHistory,
        liveDataContext,
      });
      normalized.intentHint = toolDispatchResult?.tool || body.intent_hint || "general";
      normalized.roleContext = userRole || "public";

      const r = await orch.route(normalized);

      result = {
        status: r.status,
        text: r.text,
        providerUsed: r.providerUsed,
        model: r.model,
        fallbackOccurred: Boolean(r.fallback_occurred),
        earliestRetrySeconds: r.earliest_retry_seconds || null,
        tokenUsage: r.tokenUsage,
        citations: r.citations,
        error: r.error,
        confirmation_required: r.confirmation_required || null,
      };

      const needsVerifiedToolFallback =
        toolDispatchResult?.executed &&
        toolDispatchResult.data &&
        (result.status === "graceful_failure" ||
          (result.status === "success" && !isResponseGroundedInToolResult(result.text, toolDispatchResult)));

      if (needsVerifiedToolFallback) {
        const directVerifiedText = formatDirectVerifiedToolResponse(toolDispatchResult!);
        if (directVerifiedText) {
          result = {
            ...result,
            status: "success",
            text: directVerifiedText,
            providerUsed: "lifelink-verified-db",
            model: "deterministic-formatter",
            fallbackOccurred: true,
            error: undefined,
          };
        }
      } else if (result.status === "graceful_failure" && !toolDispatchResult?.executed) {
        const staticKnowledgeText = formatStaticKnowledgeFallbackResponse(msgSanitized, ragResult);
        if (staticKnowledgeText) {
          result = {
            ...result,
            status: "success",
            text: staticKnowledgeText,
            providerUsed: "lifelink-verified-rag",
            model: "deterministic-formatter",
            fallbackOccurred: true,
            error: undefined,
          };
        }
      }
    }

    const responseBody = {
      thread_id: body.thread_id || null,
      message_id: correlationId,
      status: result.status,
      text: result.text,
      provider_used: result.providerUsed,
      model: result.model || null,
      fallback_occurred: result.fallbackOccurred,
      earliest_retry_seconds: result.earliestRetrySeconds,
      token_usage: result.tokenUsage || null,
      citations: result.citations || [],
      live_labels: [],
      tool_dispatch: toolDispatchResult,
      provenance_receipt: toolDispatchResult?.provenance_receipt || null,
      error: result.error || null,
      confirmation_required: result.status === "confirmation_required" ? { action: "Confirm the action described above.", impact: "Your account will be updated.", cancel_option: true } : null,
    };

    console.log(`[KARISHMA_GATEWAY][correlation=${correlationId}] Response status=${result.status} provider=${result.providerUsed} fallback=${result.fallbackOccurred}`);

    return new Response(JSON.stringify(responseBody), { status: 200, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  } catch (e: any) {
    const errClass = (e && typeof e.constructor === "function" && e.constructor.name) ? String(e.constructor.name) : "Unknown";
    const errMsg = (e && (e.message || String(e))) ? String(e.message || String(e)).slice(0, 200) : "none";
    console.error(`[KARISHMA_GATEWAY][correlation=${correlationId}] unhandled class=${errClass} msg=${errMsg}`);
    return new Response(JSON.stringify({ status: "graceful_failure", error: { code: "E004", message: "Graceful failure — please retry.", retryable: true } }), { status: 500, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } });
  }
});
