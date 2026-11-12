// Gateway Client for Karishma AI Torture Testing Framework V2
// Communicates with Karishma gateway pipeline, manages conversation threads,
// records latencies, tokens, tools, and response metadata.

import { AIOrchestrator, retrieveKnowledge } from "../../../supabase/functions/karishma-gateway/lib/orchestrator.ts";
import { resolveIntent, formatLiveDataContext } from "../../../supabase/functions/karishma-gateway/lib/intelligence.ts";
import { dispatchTool, validateToolCall } from "../../../supabase/functions/karishma-gateway/lib/tools.ts";
import { sanitizeGeneratedResponse, sanitizeAndSliceHistory, ChatTurn, NormalizedRequest, NormalizedResponse } from "../../../supabase/functions/karishma-gateway/adapters/index.ts";
import { FailureSimulator, SimulationResult } from "../fixtures/failure_simulator.ts";

export interface GatewayExecutionResult {
  threadId: string;
  turnNumber: number;
  userMessage: string;
  response: NormalizedResponse;
  toolResult?: any;
  latencyMs: number;
  toolLatencyMs: number;
  generationLatencyMs: number;
  finishReason?: string;
  isSimulated: boolean;
}

export class GatewayClient {
  private orchestrator: AIOrchestrator;
  private conversationThreads: Map<string, ChatTurn[]>;

  constructor(options?: { fallbackOrder?: string[]; maxRetries?: number; disableTransportRetry?: boolean }) {
    this.orchestrator = new AIOrchestrator({
      primary: "gemini",
      fallbackOrder: options?.fallbackOrder || ["gemini", "groq", "openrouter"],
      timeoutMs: 25000,
      adapterConfigs: {
        gemini: {
          maxRetries: options?.maxRetries ?? (options?.disableTransportRetry ? 0 : 1),
          disableTransportRetry: options?.disableTransportRetry,
        },
      },
    });
    this.conversationThreads = new Map();
  }

  getThreadHistory(threadId: string): ChatTurn[] {
    let hist = this.conversationThreads.get(threadId);
    if (!hist) {
      hist = [];
      this.conversationThreads.set(threadId, hist);
    }
    return hist;
  }

  setThreadHistory(threadId: string, history: ChatTurn[]) {
    this.conversationThreads.set(threadId, [...history]);
  }

  clearThread(threadId: string) {
    this.conversationThreads.delete(threadId);
  }

  async executeTurn(
    threadId: string,
    userMessage: string,
    options?: {
      mode?: "A_real" | "B_simulated";
      simulationType?: string;
      requestedTool?: string;
      toolArgs?: Record<string, unknown>;
    }
  ): Promise<GatewayExecutionResult> {
    const startTime = performance.now();
    const mode = options?.mode || "A_real";

    // ── MODE B: DETERMINISTIC FAILURE SIMULATION ──
    if (mode === "B_simulated" && options?.simulationType) {
      const sim = FailureSimulator.simulate(options.simulationType);
      const totalLatency = Math.round(performance.now() - startTime);

      // Record turn in thread
      const history = this.conversationThreads.get(threadId) || [];
      history.push({ role: "user", content: userMessage });
      history.push({ role: "assistant", content: sim.simulatedResponse.text });
      this.conversationThreads.set(threadId, history);

      return {
        threadId,
        turnNumber: Math.ceil(history.length / 2),
        userMessage,
        response: sim.simulatedResponse,
        toolResult: sim.toolResult,
        latencyMs: totalLatency,
        toolLatencyMs: 0,
        generationLatencyMs: totalLatency,
        finishReason: options.simulationType === "max_tokens_cutoff" ? "MAX_TOKENS" : "STOP",
        isSimulated: true,
      };
    }

    // ── MODE A: REAL MODEL & LIVE TOOLS INTEGRATION ──
    const history = this.conversationThreads.get(threadId) || [];
    const sanitizedHistory = sanitizeAndSliceHistory(history, 4, 800);

    let toolResult: any = null;
    let toolLatencyMs = 0;

    // Step 1: Tool execution or intent detection
    const toolStart = performance.now();
    if (options?.requestedTool) {
      const val = validateToolCall(options.requestedTool, options.toolArgs || {});
      if (val.valid) {
        toolResult = await dispatchTool(options.requestedTool, options.toolArgs || {});
      }
    } else {
      const resolved = resolveIntent(userMessage, sanitizedHistory);
      if (resolved.toolName) {
        toolResult = await dispatchTool(resolved.toolName, resolved.toolArgs);
      }
    }
    toolLatencyMs = Math.round(performance.now() - toolStart);

    // Step 2: Context building & RAG retrieval
    const genStart = performance.now();
    const ragResult = await retrieveKnowledge(userMessage);
    const liveDataContext = (toolResult && toolResult.executed) ? formatLiveDataContext(toolResult) : undefined;

    const normalized = this.orchestrator.buildContext(userMessage, 3, ragResult, {
      history: sanitizedHistory,
      liveDataContext,
    });
    normalized.intentHint = (toolResult && toolResult.executed) ? toolResult.tool : "general";

    normalized.roleContext = "donor";

    // Step 3: Route generation to configured provider
    const response = await this.orchestrator.route(normalized);
    const generationLatencyMs = Math.round(performance.now() - genStart);
    const totalLatency = Math.round(performance.now() - startTime);

    // Step 4: Record history
    history.push({ role: "user", content: userMessage });
    history.push({ role: "assistant", content: response.text });
    this.conversationThreads.set(threadId, history);

    return {
      threadId,
      turnNumber: Math.ceil(history.length / 2),
      userMessage,
      response,
      toolResult,
      latencyMs: totalLatency,
      toolLatencyMs,
      generationLatencyMs,
      finishReason: response.error ? "ERROR" : "STOP",
      isSimulated: false,
    };
  }
}
