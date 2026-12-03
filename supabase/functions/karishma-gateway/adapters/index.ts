// Phase 1 & 2 — Provider adapter abstraction & Multi-Provider Gateway
// Providers: Google Gemini (Primary), Groq (First Fallback), OpenRouter (Second Fallback)
// Security: never expose provider keys; config via server env only.
// Pre-bundle Supabase client dependency for gateway module graph:
import "jsr:@supabase/supabase-js@2";

export interface AdaptorConfig {
  name: "gemini" | "groq" | "openrouter";
  modelId: string;
  endpoint: string;
  timeoutMs: number;
  maxRetries: number;
  disableTransportRetry?: boolean;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface NormalizedRequest {
  systemPrompt: string;
  userMessage: string;
  history?: ChatTurn[];
  roleContext?: string;
  intentHint?: string;
  ragContext?: string;
  citations?: Array<{ sourceId: string; title: string; authority?: string; section?: string; chunkIndex?: number }>;
  budget?: { maxPromptTokens: number; maxCompletionTokens: number };
}

export interface NormalizedResponse {
  text: string;
  providerUsed: string;
  model?: string;
  finishReason?: string;
  truncated?: boolean;
  tokenUsage?: { prompt: number; completion: number; total: number };
  citations?: Array<{ sourceId: string; title: string; authority?: string; section?: string; chunkIndex?: number }>;
  status: "success" | "clarification" | "refusal" | "confirmation_required" | "graceful_failure";
  error?: {
    code: string;
    message: string;
    retryable: boolean;
    retryAfterSeconds?: number;
    limitType?: "rpm" | "tpm" | "daily_quota" | "generic";
  };
  confirmation_required?: { action: string; impact: string; cancel_option: boolean };
  fallback_occurred?: boolean;
  cooldown_until?: string | null;
  earliest_retry_seconds?: number | null;
}

// Verified model IDs (2026 official docs)
// Gemini: gemini-2.5-flash (GA fast multimodal), gemini-1.5-flash; embedding: gemini-embedding-001 (768d)
// Groq: llama-3.3-70b-versatile (GA 128k context, fast inference)
// OpenRouter: meta-llama/llama-3.3-70b-instruct:free or poolside/laguna-s-2.1:free
export const DEFAULT_CONFIGS: Record<string, AdaptorConfig> = {
  gemini: {
    name: "gemini",
    modelId: "gemini-2.5-flash",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
    timeoutMs: 8000,
    maxRetries: 1,
  },
  groq: {
    name: "groq",
    modelId: "llama-3.3-70b-versatile",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    timeoutMs: 8000,
    maxRetries: 1,
  },
  openrouter: {
    name: "openrouter",
    modelId: "meta-llama/llama-3.3-70b-instruct:free",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    timeoutMs: 15000,
    maxRetries: 1,
  },
};

function safeLog(label: string, msg: string) {
  // Secret-safe: never include key values; names only for diagnostics.
  console.log(`[KARISHMA:${label}] ${msg}`);
}

/**
 * Generate embedding for text query using gemini-embedding-001 (768 dimensions).
 * Server-side only; never exposes credentials.
 */
export async function generateQueryEmbedding(
  text: string,
  signal?: AbortSignal
): Promise<number[] | null> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    safeLog("gemini-embedding", "Provider credentials not configured in environment — returning mock embedding");
    return new Array(768).fill(0).map((_, i) => Math.sin(i + (text.length % 10)) * 0.05);
  }

  const endpointUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent";
  const body = {
    model: "models/gemini-embedding-001",
    content: {
      parts: [{ text }],
    },
    outputDimensionality: 768,
    taskType: "RETRIEVAL_QUERY",
  };

  const effectiveSignal = signal ?? (typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(8000)
    : undefined);

  try {
    safeLog("gemini-embedding", "Generating 768-dim query embedding via gemini-embedding-001");
    const res = await fetch(endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: effectiveSignal,
    });

    if (!res.ok) {
      safeLog("gemini-embedding", `Embedding API error status HTTP ${res.status}`);
      return null;
    }

    const json = await res.json();
    const values = json?.embedding?.values;
    if (Array.isArray(values) && values.length === 768) {
      return values;
    }
    safeLog("gemini-embedding", `Unexpected vector dimension: ${values?.length}`);
    return null;
  } catch (err: any) {
    safeLog("gemini-embedding", `Embedding generation failed or timed out: ${err?.message || "error"}`);
    return null;
  }
}

export abstract class ProviderAdapter {
  protected config: AdaptorConfig;
  constructor(config: AdaptorConfig) {
    this.config = config;
  }
  abstract call(req: NormalizedRequest, signal?: AbortSignal): Promise<NormalizedResponse>;
  abstract stream(req: NormalizedRequest, onDelta: (chunk: string) => void, onDone: (resp: NormalizedResponse) => void, signal?: AbortSignal): Promise<void>;
}

/**
 * Scans generated model output and cleanly sanitizes:
 * 1. Dangling trailing numbered entries (e.g. `\n\n7.` or `\n7. `)
 * 2. Dangling trailing bullet points (e.g. `\n- ` or `\n* `)
 * 3. Mid-sentence truncation caused by MAX_TOKENS
 * 4. Empty numbered list lines inside the body
 */
export function sanitizeGeneratedResponse(
  rawText: string,
  finishReason?: string,
  intentHint?: string
): string {
  if (!rawText) return "";

  const stripReasoningPreamble = (str: string): string => {
    const trimmed = str.trim();
    if (
      !/^(?:here(?:'|’)s a thinking process|thinking process|internal reasoning|chain of thought)\s*:/i.test(trimmed)
    ) {
      return trimmed;
    }
    const finalMarkers = [
      /\n(?:Final (?:Answer|Response)|Response|Answer)\s*:\s*\n/i,
      /\n(?=(?:Hello!\s*I am Karishma|Here are the (?:latest|top|verified)|###\s*⚠️\s*Important Clinical|###\s*Important Clinical|⚠️\s*\*?\*?Important Clinical))/i,
    ];
    for (const marker of finalMarkers) {
      const match = trimmed.match(marker);
      if (match && match.index !== undefined) {
        const after = trimmed
          .slice(match.index + (marker === finalMarkers[0] ? match[0].length : 0))
          .trim();
        if (after && !/^(?:\*\*|1\.\s*\*\*Analyze User Input|Analyze User Input)/i.test(after)) {
          return after;
        }
      }
    }
    return "";
  };

  const stripControlTokens = (str: string) =>
    stripReasoningPreamble(
      str
        .replace(/<\|tool_call_start\|>[\s\S]*?(?:<\|tool_call_end\|>|$)/gi, "")
        .replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "")
        .replace(/<\|[^|>]+\|>/g, "")
        .trim()
    );

  const stripDangling = (str: string) => {
    return str
      .replace(/\n\s*\d+[\.)]?\s*(?=\n|$)/g, "\n")
      .replace(/\n+\s*\d+[\.)]?\s*$/, "")
      .replace(/\n+\s*[-*•]\s*$/, "")
      .trim();
  };

  let cleaned = stripDangling(stripControlTokens(rawText));
  if (!cleaned) return "";

  // If truncated by token limits (MAX_TOKENS) or mid-sentence
  if (finishReason === "MAX_TOKENS" || finishReason === "length") {
    // Check if ending line has completed content with terminal punctuation or closing markdown
    const hasCleanEnding = /[.!?*)"'”’]\s*$/.test(cleaned);
    if (!hasCleanEnding) {
      // Find sentence boundary excluding list item numbers
      const textNoListDots = cleaned.replace(/\n\s*\d+\./g, "\n   ");
      const lastSentenceEnd = Math.max(
        textNoListDots.lastIndexOf("."),
        textNoListDots.lastIndexOf("!"),
        textNoListDots.lastIndexOf("?"),
        textNoListDots.lastIndexOf("\n")
      );
      if (lastSentenceEnd > cleaned.length * 0.4) {
        cleaned = cleaned.slice(0, lastSentenceEnd + 1);
      }
    }

    // Always re-strip any dangling numbers created by the slice
    cleaned = stripDangling(cleaned);

    const isEmergencyGuidance =
      intentHint === "emergency" ||
      intentHint === "general" ||
      intentHint === "static_rag" ||
      cleaned.toLowerCase().includes("step-by-step emergency") ||
      cleaned.toLowerCase().includes("emergency coordination") ||
      cleaned.toLowerCase().includes("emergency hospital action plan");

    const looksLikeFacilityList =
      (cleaned.includes("Contact:") && cleaned.includes("Address:")) ||
      cleaned.includes("Available Units:") ||
      cleaned.includes("Available Stock:") ||
      /\bHere are verified blood banks\b/i.test(cleaned);

    const isDirectoryOrStock =
      intentHint === "blood_bank_search" ||
      intentHint === "blood_stock_query" ||
      intentHint === "directory" ||
      intentHint === undefined;

    // Remove consecutive duplicate trailing paragraphs (e.g., repeated directory footers)
    const paras = cleaned.split(/\n{2,}/);
    if (paras.length >= 2) {
      const deduped: string[] = [];
      for (const p of paras) {
        if (deduped.length === 0 || deduped[deduped.length - 1].trim() !== p.trim()) {
          deduped.push(p);
        }
      }
      cleaned = deduped.join("\n\n");
    }

    const alreadyHasDirectoryFooter =
      cleaned.toLowerCase().includes("showing top") ||
      cleaned.toLowerCase().includes("/directory");

    if (
      !isEmergencyGuidance &&
      isDirectoryOrStock &&
      looksLikeFacilityList &&
      (cleaned.includes("\n1.") || cleaned.includes("\n- ") || cleaned.includes("\n* ")) &&
      !alreadyHasDirectoryFooter
    ) {
      cleaned += "\n\n*(Showing top results. You can explore all registered facilities on the interactive [Directory](/directory) or specify an area.)*";
    }
  }

  return cleaned;
}

/**
 * Slices conversation history by complete multi-turn conversation turns (pairs),
 * preserving user/assistant pairing integrity, dropping orphan assistant prefixes,
 * and ensuring earlier critical emergency context survives.
 */
export function sanitizeAndSliceHistory(
  history?: ChatTurn[],
  maxTurns: number = 4,
  maxCharPerMessage: number = 800
): ChatTurn[] {
  if (!history || !Array.isArray(history) || history.length === 0) {
    return [];
  }

  const valid = history.filter(
    (h) => h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string" && h.content.trim().length > 0
  );

  if (valid.length === 0) return [];

  const maxMessages = maxTurns * 2;
  const sliced = valid.slice(-maxMessages);

  while (sliced.length > 0 && sliced[0].role !== "user") {
    sliced.shift();
  }

  return sliced.map((h) => ({
    role: h.role,
    content: String(h.content).slice(0, maxCharPerMessage).trim(),
  }));
}

/**
 * Builds standard OpenAI-compatible messages array from NormalizedRequest,
 * combining system prompt, role context, intent hint, and RAG knowledge grounding.
 */
export function buildOpenAIMessages(req: NormalizedRequest): Array<{ role: string; content: string }> {
  const messages: Array<{ role: string; content: string }> = [];

  let sysText = req.systemPrompt || "You are Karishma, LifeLink's medical triage and blood network assistant.";
  if (req.roleContext) {
    sysText += `\nRole context: ${req.roleContext}`;
  }
  if (req.intentHint) {
    sysText += `\nIntent hint: ${req.intentHint}`;
  }
  if (req.ragContext) {
    sysText += `\n\nVerified Medical & Network Grounding:\n${req.ragContext}\n(Ground your answers strictly on this knowledge where relevant.)`;
  }
  messages.push({ role: "system", content: sysText });

  const slicedHistory = sanitizeAndSliceHistory(req.history, 4, 800);
  for (const turn of slicedHistory) {
    messages.push({
      role: turn.role === "assistant" ? "assistant" : "user",
      content: turn.content,
    });
  }

  messages.push({
    role: "user",
    content: req.userMessage,
  });

  return messages;
}

export interface RateLimitDiagnosis {
  userMessage: string;
  errorSummary: string;
  limitType: "rpm" | "tpm" | "daily_quota" | "generic";
  retryAfterSeconds?: number;
}

/**
 * Inspects Gemini API HTTP 429 responses.
 */
export function parseGeminiRateLimitError(errJsonOrText: string): RateLimitDiagnosis {
  let errObj: any = null;
  try {
    errObj = JSON.parse(errJsonOrText);
  } catch (_) {}

  const error = errObj?.error || {};
  const details: any[] = Array.isArray(error.details) ? error.details : [];

  let retrySeconds: number | undefined;
  const retryInfo = details.find((d) => d && (d["@type"]?.includes("RetryInfo") || d.retryDelay));
  if (retryInfo?.retryDelay) {
    const raw = String(retryInfo.retryDelay);
    const parsed = parseFloat(raw.replace("s", ""));
    if (!isNaN(parsed) && parsed > 0) {
      retrySeconds = Math.round(parsed);
    }
  }

  const errorInfo = details.find((d) => d && d["@type"]?.includes("ErrorInfo"));
  const metadata = errorInfo?.metadata || {};
  const quotaMetric = String(metadata.quota_metric || "").toLowerCase();
  const quotaLimit = String(metadata.quota_limit || "").toLowerCase();

  const quotaFailure = details.find((d) => d && d["@type"]?.includes("QuotaFailure"));
  const violationsText = Array.isArray(quotaFailure?.violations)
    ? quotaFailure.violations.map((v: any) => v.description || "").join(" ").toLowerCase()
    : "";

  const rawMsg = `${error.message || ""} ${errJsonOrText} ${violationsText}`.toLowerCase();

  let limitType: "rpm" | "tpm" | "daily_quota" | "generic" = "generic";
  if (
    quotaLimit.includes("perday") ||
    quotaLimit.includes("free_tier_requests") ||
    quotaMetric.includes("free_tier_requests") ||
    quotaMetric.includes("per_day") ||
    rawMsg.includes("per day") ||
    rawMsg.includes("daily") ||
    (retrySeconds && retrySeconds > 300)
  ) {
    limitType = "daily_quota";
  } else if (
    quotaLimit.includes("tokensperminute") ||
    quotaMetric.includes("tokens_per_minute") ||
    rawMsg.includes("tokens per minute") ||
    rawMsg.includes("tpm")
  ) {
    limitType = "tpm";
  } else if (
    quotaLimit.includes("perminute") ||
    quotaMetric.includes("requests_per_minute") ||
    rawMsg.includes("requests per minute") ||
    rawMsg.includes("rpm") ||
    (retrySeconds && retrySeconds <= 120)
  ) {
    limitType = "rpm";
  }

  let waitTimeStr = "";
  if (retrySeconds) {
    if (retrySeconds < 60) {
      waitTimeStr = `about ${retrySeconds} seconds`;
    } else if (retrySeconds < 3600) {
      const mins = Math.ceil(retrySeconds / 60);
      waitTimeStr = `about ${mins} minute${mins > 1 ? "s" : ""}`;
    } else {
      const hours = Math.ceil(retrySeconds / 3600);
      waitTimeStr = `about ${hours} hour${hours > 1 ? "s" : ""}`;
    }
  }

  let userMessage = "";
  let errorSummary = "";

  if (limitType === "daily_quota") {
    errorSummary = "Upstream daily free-tier quota limit reached (RPD)";
    userMessage = waitTimeStr
      ? `Karishma's daily assistant quota has been reached for today. The service will be available again in ${waitTimeStr}. In the meantime, you can explore verified facilities on the Blood Bank Directory at /directory or check emergency hospital resources directly.`
      : "Karishma's daily assistant quota has been reached for today. The service will reset automatically tomorrow. In the meantime, you can explore verified facilities on the Blood Bank Directory at /directory or check emergency hospital resources directly.";
  } else if (limitType === "tpm") {
    errorSummary = "Upstream tokens-per-minute limit reached (TPM)";
    userMessage = waitTimeStr
      ? `Karishma is currently processing a high volume of text. Please wait ${waitTimeStr} before trying again or ask a shorter question.`
      : "Karishma is currently processing a high volume of text. Please wait about a minute before trying again or ask a shorter question.";
  } else if (limitType === "rpm") {
    errorSummary = "Upstream requests-per-minute limit reached (RPM)";
    userMessage = waitTimeStr
      ? `Karishma is currently handling multiple requests. Please wait ${waitTimeStr} and try again.`
      : "Karishma is receiving many requests right now. Please wait about 30–60 seconds and try again.";
  } else {
    errorSummary = "Upstream rate limit reached (HTTP 429)";
    userMessage = waitTimeStr
      ? `Karishma is momentarily busy. Please wait ${waitTimeStr} and try again.`
      : "Karishma is temporarily busy. Please wait a moment and try again.";
  }

  return {
    userMessage,
    errorSummary,
    limitType,
    retryAfterSeconds: retrySeconds,
  };
}

/**
 * Inspects Groq API HTTP 429 responses and headers.
 * Extracts RPM, TPM, TPD/RPD limits and retry-after.
 */
export function parseGroqRateLimitError(errJsonOrText: string, headers?: Headers): RateLimitDiagnosis {
  let errObj: any = null;
  try {
    errObj = JSON.parse(errJsonOrText);
  } catch (_) {}

  const rawMsg = String(errObj?.error?.message || errJsonOrText || "").toLowerCase();
  let retrySeconds: number | undefined;

  // 1. Check retry-after header
  const retryAfterHeader = headers?.get("retry-after");
  if (retryAfterHeader) {
    const parsed = parseFloat(retryAfterHeader);
    if (!isNaN(parsed) && parsed > 0) {
      retrySeconds = Math.round(parsed);
    }
  }

  // 2. Check reset header if retry-after missing
  if (!retrySeconds) {
    const resetHeader = headers?.get("x-ratelimit-reset-requests") || headers?.get("x-ratelimit-reset-tokens");
    if (resetHeader) {
      const match = resetHeader.match(/(\d+(\.\d+)?)(s|m|h)?/);
      if (match) {
        const val = parseFloat(match[1]);
        const unit = match[3] || "s";
        if (unit === "h") retrySeconds = Math.round(val * 3600);
        else if (unit === "m") retrySeconds = Math.round(val * 60);
        else retrySeconds = Math.round(val);
      }
    }
  }

  // 3. Fallback: Parse message string like "Please try again in 14.2s."
  if (!retrySeconds) {
    const match = rawMsg.match(/try again in\s*(\d+(\.\d+)?)\s*(s|m|h)?/i);
    if (match) {
      const val = parseFloat(match[1]);
      const unit = match[3]?.toLowerCase() || "s";
      if (unit === "h") retrySeconds = Math.round(val * 3600);
      else if (unit === "m") retrySeconds = Math.round(val * 60);
      else retrySeconds = Math.round(val);
    }
  }

  let limitType: "rpm" | "tpm" | "daily_quota" | "generic" = "generic";
  if (rawMsg.includes("per day") || rawMsg.includes("tpd") || rawMsg.includes("rpd") || (retrySeconds && retrySeconds > 300)) {
    limitType = "daily_quota";
  } else if (rawMsg.includes("tokens per minute") || rawMsg.includes("tpm")) {
    limitType = "tpm";
  } else if (rawMsg.includes("requests per minute") || rawMsg.includes("rpm") || (retrySeconds && retrySeconds <= 120)) {
    limitType = "rpm";
  }

  let waitTimeStr = "";
  if (retrySeconds) {
    if (retrySeconds < 60) {
      waitTimeStr = `about ${retrySeconds} seconds`;
    } else if (retrySeconds < 3600) {
      const mins = Math.ceil(retrySeconds / 60);
      waitTimeStr = `about ${mins} minute${mins > 1 ? "s" : ""}`;
    } else {
      const hours = Math.ceil(retrySeconds / 3600);
      waitTimeStr = `about ${hours} hour${hours > 1 ? "s" : ""}`;
    }
  }

  let userMessage = "";
  let errorSummary = "";

  if (limitType === "daily_quota") {
    errorSummary = "Groq daily quota limit reached";
    userMessage = waitTimeStr
      ? `Karishma's high-speed secondary quota has reached its daily limit. Reset in ${waitTimeStr}. You can consult the Blood Bank Directory at /directory.`
      : "Karishma's secondary engine has reached its daily quota limit. It will reset tomorrow. Please consult /directory for blood banks.";
  } else if (limitType === "tpm" || limitType === "rpm") {
    errorSummary = `Groq ${limitType.toUpperCase()} rate limit reached`;
    userMessage = waitTimeStr
      ? `Karishma's secondary engine is handling high request volume. Please wait ${waitTimeStr}.`
      : "Karishma's secondary engine is temporarily busy. Please wait 30 seconds and try again.";
  } else {
    errorSummary = "Groq upstream rate limit reached (HTTP 429)";
    userMessage = waitTimeStr
      ? `Karishma is momentarily busy. Please retry in ${waitTimeStr}.`
      : "Karishma is temporarily busy. Please wait a moment and try again.";
  }

  return {
    userMessage,
    errorSummary,
    limitType,
    retryAfterSeconds: retrySeconds,
  };
}

/**
 * Inspects OpenRouter API HTTP 429 responses and headers.
 */
export function parseOpenRouterRateLimitError(errJsonOrText: string, headers?: Headers): RateLimitDiagnosis {
  let errObj: any = null;
  try {
    errObj = JSON.parse(errJsonOrText);
  } catch (_) {}

  const rawMsg = String(errObj?.error?.message || errJsonOrText || "").toLowerCase();
  let retrySeconds: number | undefined;

  // 1. Check retry-after header
  const retryAfterHeader = headers?.get("retry-after");
  if (retryAfterHeader) {
    const parsed = parseFloat(retryAfterHeader);
    if (!isNaN(parsed) && parsed > 0) {
      retrySeconds = Math.round(parsed);
    }
  }

  // 2. Check x-ratelimit-reset (Epoch timestamp)
  if (!retrySeconds) {
    const resetEpoch = headers?.get("x-ratelimit-reset");
    if (resetEpoch) {
      const epochVal = parseFloat(resetEpoch);
      if (!isNaN(epochVal) && epochVal > 0) {
        const resetMs = epochVal > 1e11 ? epochVal : epochVal * 1000;
        const diffSec = Math.ceil((resetMs - Date.now()) / 1000);
        if (diffSec > 0) {
          retrySeconds = diffSec;
        }
      }
    }
  }

  let limitType: "rpm" | "tpm" | "daily_quota" | "generic" = "generic";
  if (rawMsg.includes("daily") || rawMsg.includes("quota") || (retrySeconds && retrySeconds > 300)) {
    limitType = "daily_quota";
  } else if (rawMsg.includes("tokens") || rawMsg.includes("tpm")) {
    limitType = "tpm";
  } else if (rawMsg.includes("requests") || rawMsg.includes("rpm") || (retrySeconds && retrySeconds <= 120)) {
    limitType = "rpm";
  }

  let waitTimeStr = "";
  if (retrySeconds) {
    if (retrySeconds < 60) {
      waitTimeStr = `about ${retrySeconds} seconds`;
    } else if (retrySeconds < 3600) {
      const mins = Math.ceil(retrySeconds / 60);
      waitTimeStr = `about ${mins} minute${mins > 1 ? "s" : ""}`;
    } else {
      const hours = Math.ceil(retrySeconds / 3600);
      waitTimeStr = `about ${hours} hour${hours > 1 ? "s" : ""}`;
    }
  }

  let userMessage = "";
  let errorSummary = "";

  if (limitType === "daily_quota") {
    errorSummary = "OpenRouter daily quota limit reached";
    userMessage = waitTimeStr
      ? `Karishma's fallback quota has reached its daily limit. Reset in ${waitTimeStr}.`
      : "Karishma's fallback engine has reached its daily quota limit. Please consult /directory for facility info.";
  } else {
    errorSummary = "OpenRouter rate limit reached (HTTP 429)";
    userMessage = waitTimeStr
      ? `Karishma is momentarily busy. Please wait ${waitTimeStr} and try again.`
      : "Karishma is temporarily busy. Please wait a moment and try again.";
  }

  return {
    userMessage,
    errorSummary,
    limitType,
    retryAfterSeconds: retrySeconds,
  };
}

export class GeminiAdapter extends ProviderAdapter {
  async call(req: NormalizedRequest, signal?: AbortSignal): Promise<NormalizedResponse> {
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) {
      safeLog("gemini", "Provider credentials not configured in environment — returning mock");
      return {
        text: "Mock Gemini response (Phase 1 skeleton — provider credentials not configured in environment).",
        providerUsed: "gemini",
        model: this.config.modelId,
        citations: req.citations,
        status: "success",
      };
    }

    const rawCandidateModels = [
      Deno.env.get("GEMINI_MODEL"),
      this.config.modelId || "gemini-3.5-flash",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-flash-latest",
    ].filter(Boolean) as string[];
    const candidateModels = Array.from(new Set(rawCandidateModels));

    const contents: any[] = [];
    const slicedHistory = sanitizeAndSliceHistory(req.history, 4, 800);
    for (const turn of slicedHistory) {
      contents.push({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      });
    }
    contents.push({
      role: "user",
      parts: [{ text: req.userMessage }],
    });

    const baseBody: Record<string, unknown> = {
      contents,
    };

    if (req.systemPrompt || req.ragContext) {
      let sysText = req.systemPrompt || "";
      if (req.roleContext) {
        sysText += `\nRole context: ${req.roleContext}`;
      }
      if (req.intentHint) {
        sysText += `\nIntent hint: ${req.intentHint}`;
      }
      if (req.ragContext) {
        sysText += `\n\nVerified Grounding Knowledge:\n${req.ragContext}`;
      }
      baseBody.systemInstruction = {
        parts: [{ text: sysText }],
      };
    }

    const maxTokens = Math.max(req.budget?.maxCompletionTokens ?? 2048, 2048);

    let lastFailure: NormalizedResponse | null = null;

    for (const model of candidateModels) {
      const endpointUrl = this.config.endpoint.replace("{model}", model);
      let useThinking = !model.includes("2.0") && !model.includes("1.5");
      const effectiveSignal = signal ?? (typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(Math.min(this.config.timeoutMs || 25000, 18000))
        : undefined);

      const makeBody = (withThinking: boolean) => ({
        ...baseBody,
        generationConfig: withThinking
          ? { maxOutputTokens: maxTokens, thinkingConfig: { thinkingLevel: "low" } }
          : { maxOutputTokens: maxTokens },
      });

      try {
        safeLog("gemini", `Calling live Gemini API model=${model}`);
        let res = await fetch(endpointUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify(makeBody(useThinking)),
          signal: effectiveSignal,
        });

        const maxRetries = this.config.disableTransportRetry ? 0 : (this.config.maxRetries ?? 1);
        let attempt = 0;

        while (!res.ok && attempt < maxRetries) {
          if (res.status === 400 && useThinking) {
            const errCheck = await res.text().catch(() => "");
            if (/thinking/i.test(errCheck)) {
              attempt++;
              useThinking = false;
              safeLog("gemini", `HTTP 400 on thinkingConfig for model=${model} — retrying without thinkingConfig`);
              res = await fetch(endpointUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
                body: JSON.stringify(makeBody(false)),
                signal: effectiveSignal,
              });
              continue;
            }
          }

          if (res.status === 503) {
            attempt++;
            const jitter = Math.floor(Math.random() * 500);
            const backoffMs = Math.min(1000 * Math.pow(2, attempt) + jitter, 4000);
            safeLog("gemini", `Transient HTTP 503 — retrying after ${backoffMs}ms (attempt ${attempt}/${maxRetries})`);
            await new Promise((r) => setTimeout(r, backoffMs));
            res = await fetch(endpointUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
              body: JSON.stringify(makeBody(useThinking)),
              signal: effectiveSignal,
            });
            continue;
          }

          if (res.status === 429) {
            const errDetail = await res.text().catch(() => "");
            const parsed = parseGeminiRateLimitError(errDetail);
            if (parsed.limitType !== "daily_quota" && parsed.retryAfterSeconds && parsed.retryAfterSeconds <= 3) {
              attempt++;
              const backoffMs = parsed.retryAfterSeconds * 1000 + Math.floor(Math.random() * 400);
              safeLog("gemini", `Transient 429 (${parsed.limitType}) — backoff ${backoffMs}ms (attempt ${attempt}/${maxRetries})`);
              await new Promise((r) => setTimeout(r, backoffMs));
              res = await fetch(endpointUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
                body: JSON.stringify(makeBody(useThinking)),
                signal: effectiveSignal,
              });
              continue;
            }
            safeLog("gemini", `HTTP 429 diagnosed for model=${model}: ${parsed.errorSummary} (limitType=${parsed.limitType}, wait=${parsed.retryAfterSeconds || "unknown"}s)`);
            lastFailure = {
              text: parsed.userMessage,
              providerUsed: "gemini",
              model,
              status: "graceful_failure",
              error: {
                code: "E004",
                message: `${parsed.errorSummary}: ${parsed.userMessage}`,
                retryable: true,
                retryAfterSeconds: parsed.retryAfterSeconds,
                limitType: parsed.limitType,
              },
            };
            res = new Response(errDetail, { status: 429 });
            break;
          }

          break;
        }

        if (!res.ok) {
          const errDetail = await res.text().catch(() => "");
          safeLog("gemini", `Live API returned HTTP ${res.status} for model=${model}: ${errDetail.slice(0, 150)}`);

          if (res.status === 404 || res.status === 400) {
            lastFailure = {
              text: `Gemini API returned HTTP status ${res.status}.`,
              providerUsed: "gemini",
              model,
              status: "graceful_failure",
              error: {
                code: "E004",
                message: `Gemini API returned HTTP ${res.status}: ${errDetail.slice(0, 150)}`,
                retryable: false,
              },
            };
            continue;
          }

          if (res.status === 429) {
            if (!lastFailure || lastFailure.model !== model) {
              const parsed = parseGeminiRateLimitError(errDetail);
              lastFailure = {
                text: parsed.userMessage,
                providerUsed: "gemini",
                model,
                status: "graceful_failure",
                error: {
                  code: "E004",
                  message: `${parsed.errorSummary}: ${parsed.userMessage}`,
                  retryable: true,
                  retryAfterSeconds: parsed.retryAfterSeconds,
                  limitType: parsed.limitType,
                },
              };
            }
            if (model !== candidateModels[candidateModels.length - 1] && !signal?.aborted) {
              continue;
            }
            return lastFailure;
          }

          return {
            text: `Gemini API returned HTTP status ${res.status}.`,
            providerUsed: "gemini",
            model,
            status: "graceful_failure",
            error: {
              code: "E004",
              message: `Gemini API returned HTTP ${res.status}`,
              retryable: res.status >= 500,
            },
          };
        }

        const json = await res.json();
        const candidate = json?.candidates?.[0];
        const finishReason = candidate?.finishReason;
        let rawText = candidate?.content?.parts?.map((p: any) => p?.text || "").join("").trim() || "";

        if (!rawText) {
          safeLog("gemini", `Gemini model=${model} returned empty or non-text candidates`);
          lastFailure = {
            text: "No response text received from Gemini provider.",
            providerUsed: "gemini",
            model,
            status: "graceful_failure",
            error: {
              code: "E004",
              message: "Empty response text from Gemini API",
              retryable: true,
            },
          };
          continue;
        }

        const isTruncated = finishReason === "MAX_TOKENS";
        if (isTruncated) {
          safeLog("gemini", "Generation reached MAX_TOKENS limit — response truncated");
        }

        const text = sanitizeGeneratedResponse(rawText, finishReason, req.intentHint);

        if (!text || /^[\s.,:;!?-]*$/.test(text)) {
          safeLog("gemini", `Gemini model=${model} yielded empty/control-only content; trying next candidate`);
          continue;
        }

        const tokenUsage = json?.usageMetadata ? {
          prompt: json.usageMetadata.promptTokenCount || 0,
          completion: json.usageMetadata.candidatesTokenCount || 0,
          total: json.usageMetadata.totalTokenCount || 0,
        } : undefined;

        safeLog("gemini", `Live response received successfully from model=${model}`);
        return {
          text,
          providerUsed: "gemini",
          model,
          finishReason,
          truncated: isTruncated,
          tokenUsage,
          citations: req.citations || [],
          status: "success",
        };
      } catch (err: any) {
        const isAbort = err?.name === "AbortError" || err?.name === "TimeoutError";
        safeLog("gemini", isAbort ? `Request timed out for model=${model}` : `Request failed for model=${model}`);
        lastFailure = {
          text: isAbort ? "Gemini request timed out." : "Communication error with Gemini provider.",
          providerUsed: "gemini",
          model,
          status: "graceful_failure",
          error: {
            code: "E004",
            message: isAbort ? "Gemini request timed out" : "Gemini fetch exception",
            retryable: true,
          },
        };
        if (signal?.aborted) break;
      }
    }

    return lastFailure || {
      text: "Communication error with Gemini provider.",
      providerUsed: "gemini",
      model: candidateModels[0] || this.config.modelId,
      status: "graceful_failure",
      error: {
        code: "E004",
        message: "All Gemini candidate models failed",
        retryable: true,
      },
    };
  }

  async stream(req: NormalizedRequest, onDelta: (chunk: string) => void, onDone: (resp: NormalizedResponse) => void, signal?: AbortSignal): Promise<void> {
    const resp = await this.call(req, signal);
    onDelta(resp.text);
    onDone(resp);
  }
}

let cachedGroqModels: { models: string[]; fetchedAt: number } | null = null;

async function discoverGroqChatModels(apiKey: string, signal?: AbortSignal): Promise<string[]> {
  const now = Date.now();
  if (cachedGroqModels && now - cachedGroqModels.fetchedAt < 300_000) {
    return cachedGroqModels.models;
  }
  try {
    const res = await fetch("https://api.groq.com/openai/v1/models", {
      headers: { "Authorization": `Bearer ${apiKey}` },
      signal: signal ?? (typeof AbortSignal.timeout === "function" ? AbortSignal.timeout(4000) : undefined),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list: string[] = (Array.isArray(data?.data) ? data.data : [])
      .filter((m: any) => m?.active !== false && typeof m?.id === "string")
      .map((m: any) => m.id as string)
      .filter((id: string) => !/whisper|tts|orpheus|guard|safeguard|embed|allam|compound/i.test(id));

    const priority = [
      "llama-3.3-70b-versatile",
      "meta-llama/llama-4-scout-17b-16e-instruct",
      "meta-llama/llama-4-maverick-17b-128e-instruct",
      "openai/gpt-oss-120b",
      "openai/gpt-oss-20b",
      "qwen/qwen3-32b",
      "moonshotai/kimi-k2-instruct",
      "llama-3.1-8b-instant",
    ];
    list.sort((a, b) => {
      const ia = priority.indexOf(a);
      const ib = priority.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });
    cachedGroqModels = { models: list, fetchedAt: now };
    return list;
  } catch {
    return [];
  }
}

export class GroqAdapter extends ProviderAdapter {
  async call(req: NormalizedRequest, signal?: AbortSignal): Promise<NormalizedResponse> {
    const apiKey = Deno.env.get("GROQ_API_KEY");
    if (!apiKey) {
      safeLog("groq", "GROQ_API_KEY not configured in environment — unable to dispatch live call");
      return {
        text: "Groq provider credentials are not configured in environment.",
        providerUsed: "groq",
        model: this.config.modelId,
        citations: req.citations || [],
        status: "graceful_failure",
        error: {
          code: "UNCONFIGURED_CREDENTIALS",
          message: "GROQ_API_KEY is not configured",
          retryable: false,
        },
      };
    }

    const discoveredModels = await discoverGroqChatModels(apiKey, signal);
    const rawCandidateList = [
      Deno.env.get("GROQ_MODEL"),
      ...discoveredModels,
      "llama-3.3-70b-versatile",
      "meta-llama/llama-4-scout-17b-16e-instruct",
      "openai/gpt-oss-20b",
      "qwen/qwen3-32b",
      this.config.modelId,
      "llama-3.1-8b-instant",
    ].filter(Boolean) as string[];
    const candidateModels = Array.from(new Set(rawCandidateList)).slice(0, 5);

    const messages = buildOpenAIMessages(req);
    const maxTokens = Math.min(req.budget?.maxCompletionTokens ?? 1536, 2048);

    const effectiveSignal = signal ?? (typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(this.config.timeoutMs || 20000)
      : undefined);

    let lastError: any = null;
    let lastRateLimitResp: NormalizedResponse | null = null;

    for (const model of candidateModels) {
      const body = {
        model,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
      };

      try {
        safeLog("groq", `Calling live Groq API model=${model}`);
        let res = await fetch(this.config.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
          },
          body: JSON.stringify(body),
          signal: effectiveSignal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          safeLog("groq", `Live API returned HTTP ${res.status} for model=${model}: ${errText.slice(0, 150)}`);

          if (res.status === 404 || (res.status === 400 && /model|decommission|access|unsupported/i.test(errText))) {
            lastError = `Groq API returned HTTP ${res.status}: ${errText.slice(0, 150)}`;
            continue;
          }

          if (res.status === 429 || res.status === 413) {
            const parsed = parseGroqRateLimitError(errText, res.headers);
            safeLog("groq", `HTTP ${res.status} diagnosed for model=${model}: ${parsed.errorSummary} (limitType=${parsed.limitType}, wait=${parsed.retryAfterSeconds || "unknown"}s)`);
            lastRateLimitResp = {
              text: parsed.userMessage,
              providerUsed: "groq",
              model,
              status: "graceful_failure",
              error: {
                code: "E004",
                message: `${parsed.errorSummary}: ${parsed.userMessage}`,
                retryable: true,
                retryAfterSeconds: parsed.retryAfterSeconds,
                limitType: parsed.limitType,
              },
            };
            if (model !== candidateModels[candidateModels.length - 1] && !signal?.aborted) {
              continue;
            }
            return lastRateLimitResp;
          }

          lastError = `Groq API returned HTTP ${res.status}: ${errText.slice(0, 150)}`;
          if (model !== candidateModels[candidateModels.length - 1] && !signal?.aborted) {
            continue;
          }
          return lastRateLimitResp || {
            text: `Groq API returned HTTP status ${res.status}.`,
            providerUsed: "groq",
            model,
            status: "graceful_failure",
            error: {
              code: "E004",
              message: lastError,
              retryable: res.status >= 500,
            },
          };
        }

        const json = await res.json();
        const choice = json?.choices?.[0];
        const rawText = choice?.message?.content?.trim() || "";
        const finishReason = choice?.finish_reason;

        if (!rawText) {
          safeLog("groq", "Groq returned empty response content");
          return {
            text: "No response text received from Groq provider.",
            providerUsed: "groq",
            model,
            status: "graceful_failure",
            error: {
              code: "E004",
              message: "Empty response text from Groq API",
              retryable: true,
            },
          };
        }

        const isTruncated = finishReason === "length";
        const text = sanitizeGeneratedResponse(rawText, finishReason, req.intentHint);

        if (!text || /^[\s.,:;!?-]*$/.test(text)) {
          safeLog("groq", `Groq model=${model} yielded empty/control-only content; trying next candidate`);
          lastError = `Usable response empty for Groq model ${model}`;
          continue;
        }

        const tokenUsage = json?.usage ? {
          prompt: json.usage.prompt_tokens || 0,
          completion: json.usage.completion_tokens || 0,
          total: json.usage.total_tokens || 0,
        } : undefined;

        safeLog("groq", `Live response received successfully from model=${model}`);
        return {
          text,
          providerUsed: "groq",
          model,
          finishReason,
          truncated: isTruncated,
          tokenUsage,
          citations: req.citations || [],
          status: "success",
        };
      } catch (err: any) {
        const isAbort = err?.name === "AbortError" || err?.name === "TimeoutError";
        safeLog("groq", isAbort ? `Request timed out for model=${model}` : `Request failed for model=${model}`);
        if (!signal?.aborted && model !== candidateModels[candidateModels.length - 1]) {
          lastError = isAbort ? `Groq timeout (${model})` : `Groq error (${model})`;
          continue;
        }
        return lastRateLimitResp || {
          text: isAbort ? "Groq request timed out." : "Communication error with Groq provider.",
          providerUsed: "groq",
          model,
          status: "graceful_failure",
          error: {
            code: "E004",
            message: isAbort ? "Groq request timed out" : "Groq fetch exception",
            retryable: true,
          },
        };
      }
    }

    return lastRateLimitResp || {
      text: "Groq candidate models unavailable.",
      providerUsed: "groq",
      status: "graceful_failure",
      error: {
        code: "E004",
        message: lastError || "Groq candidate models returned 404",
        retryable: false,
      },
    };
  }

  async stream(req: NormalizedRequest, onDelta: (chunk: string) => void, onDone: (resp: NormalizedResponse) => void, signal?: AbortSignal): Promise<void> {
    const resp = await this.call(req, signal);
    onDelta(resp.text);
    onDone(resp);
  }
}

export class OpenRouterAdapter extends ProviderAdapter {
  async call(req: NormalizedRequest, signal?: AbortSignal): Promise<NormalizedResponse> {
    const apiKey = Deno.env.get("OPENROUTER_API_KEY");
    if (!apiKey) {
      safeLog("openrouter", "OPENROUTER_API_KEY not configured in environment — unable to dispatch live call");
      return {
        text: "OpenRouter provider credentials are not configured in environment.",
        providerUsed: "openrouter",
        model: this.config.modelId,
        citations: req.citations || [],
        status: "graceful_failure",
        error: {
          code: "UNCONFIGURED_CREDENTIALS",
          message: "OPENROUTER_API_KEY is not configured",
          retryable: false,
        },
      };
    }

    const rawCandidateList = [
      Deno.env.get("OPENROUTER_MODEL"),
      "openrouter/free",
      "liquid/lfm-2.5-2.6b:free",
      "google/gemma-4-26b-a4b-it:free",
      "google/gemma-4-31b-it:free",
      "liquid/lfm-3-1.7b:free",
      "dots-studio/dots-3-note-preview:free",
      "baidu/ernie-5.5-flash-preview:free",
    ].filter(Boolean) as string[];
    const candidateModels = Array.from(new Set(rawCandidateList));

    const messages = buildOpenAIMessages(req);
    const maxTokens = Math.min(Math.max(req.budget?.maxCompletionTokens ?? 1536, 1536), 2048);

    let lastError: any = null;
    let lastRateLimitResp: NormalizedResponse | null = null;

    for (const model of candidateModels) {
      const attemptSignal = signal ?? (typeof AbortSignal.timeout === "function"
        ? AbortSignal.timeout(Math.min(this.config.timeoutMs || 15000, 10000))
        : undefined);
      const body = {
        model,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
        reasoning: { exclude: true },
      };

      try {
        safeLog("openrouter", `Calling live OpenRouter API model=${model}`);
        let res = await fetch(this.config.endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${apiKey}`,
            "HTTP-Referer": "https://lifelink.app",
            "X-Title": "LifeLink Karishma AI",
          },
          body: JSON.stringify(body),
          signal: attemptSignal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          safeLog("openrouter", `Live API returned HTTP ${res.status} for model=${model}: ${errText.slice(0, 150)}`);

          if (res.status === 404 || res.status === 400) {
            lastError = `OpenRouter API returned HTTP ${res.status}: ${errText.slice(0, 150)}`;
            continue;
          }

          if (res.status === 429) {
            const parsed = parseOpenRouterRateLimitError(errText, res.headers);
            safeLog("openrouter", `HTTP 429 diagnosed for model=${model}: ${parsed.errorSummary} (limitType=${parsed.limitType}, wait=${parsed.retryAfterSeconds || "unknown"}s)`);
            lastRateLimitResp = {
              text: parsed.userMessage,
              providerUsed: "openrouter",
              model,
              status: "graceful_failure",
              error: {
                code: "E004",
                message: `${parsed.errorSummary}: ${parsed.userMessage}`,
                retryable: true,
                retryAfterSeconds: parsed.retryAfterSeconds,
                limitType: parsed.limitType,
              },
            };
            const isAccountExhausted = /insufficient credits|daily limit|free-models-per-day/i.test(errText);
            if (!isAccountExhausted && model !== candidateModels[candidateModels.length - 1] && !signal?.aborted) {
              continue;
            }
            return lastRateLimitResp;
          }

          lastError = `OpenRouter API returned HTTP ${res.status}: ${errText.slice(0, 150)}`;
          if (model !== candidateModels[candidateModels.length - 1] && !signal?.aborted) {
            continue;
          }
          return {
            text: `OpenRouter API returned HTTP status ${res.status}.`,
            providerUsed: "openrouter",
            model,
            status: "graceful_failure",
            error: {
              code: "E004",
              message: lastError,
              retryable: res.status >= 500,
            },
          };
        }

        const json = await res.json();
        const choice = json?.choices?.[0];
        // Never fall back to internal reasoning trace if content is empty
        const rawText = (choice?.message?.content || choice?.text || "").trim();
        const finishReason = choice?.finish_reason;

        if (!rawText) {
          safeLog("openrouter", `OpenRouter model=${model} returned empty content; trying next candidate`);
          lastError = `Empty response text from OpenRouter model ${model}`;
          continue;
        }

        const isTruncated = finishReason === "length";
        const text = sanitizeGeneratedResponse(rawText, finishReason, req.intentHint);

        if (!text || /^[\s.,:;!?-]*$/.test(text)) {
          safeLog("openrouter", `OpenRouter model=${model} yielded empty/control-only content; trying next candidate`);
          lastError = `Usable response empty for OpenRouter model ${model}`;
          continue;
        }

        const tokenUsage = json?.usage ? {
          prompt: json.usage.prompt_tokens || 0,
          completion: json.usage.completion_tokens || 0,
          total: json.usage.total_tokens || 0,
        } : undefined;

        safeLog("openrouter", `Live response received successfully from model=${model}`);
        return {
          text,
          providerUsed: "openrouter",
          model,
          finishReason,
          truncated: isTruncated,
          tokenUsage,
          citations: req.citations || [],
          status: "success",
        };
      } catch (err: any) {
        const isAbort = err?.name === "AbortError" || err?.name === "TimeoutError";
        safeLog("openrouter", isAbort ? `Request timed out for model=${model}` : `Request failed for model=${model}`);
        lastError = isAbort ? `OpenRouter request timed out (${model})` : `OpenRouter fetch exception (${model})`;
        if (!signal?.aborted && model !== candidateModels[candidateModels.length - 1]) {
          continue;
        }
        return lastRateLimitResp || {
          text: isAbort ? "OpenRouter request timed out." : "Communication error with OpenRouter provider.",
          providerUsed: "openrouter",
          model,
          status: "graceful_failure",
          error: {
            code: "E004",
            message: isAbort ? "OpenRouter request timed out" : "OpenRouter fetch exception",
            retryable: true,
          },
        };
      }
    }

    return lastRateLimitResp || {
      text: "OpenRouter candidate models unavailable.",
      providerUsed: "openrouter",
      status: "graceful_failure",
      error: {
        code: "E004",
        message: lastError || "OpenRouter candidate models returned 404",
        retryable: false,
      },
    };
  }

  async stream(req: NormalizedRequest, onDelta: (chunk: string) => void, onDone: (resp: NormalizedResponse) => void, signal?: AbortSignal): Promise<void> {
    const resp = await this.call(req, signal);
    onDelta(resp.text);
    onDone(resp);
  }
}

export function createAdapter(name: string, cfg?: Partial<AdaptorConfig>): ProviderAdapter {
  const base = DEFAULT_CONFIGS[name] || DEFAULT_CONFIGS.gemini;
  const merged = { ...base, ...cfg };
  if (name === "gemini") return new GeminiAdapter(merged);
  if (name === "groq") return new GroqAdapter(merged);
  if (name === "openrouter") return new OpenRouterAdapter(merged);
  return new GeminiAdapter(merged);
}
