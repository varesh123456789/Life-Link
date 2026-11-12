import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabaseClient";
import { renderFormattedMarkdown } from "../components/karishma/KarishmaMarkdownRenderer";
import "../components/karishma/morph-orb.css";

export default function ChatPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState("idle");
  const threadIdRef = useRef(crypto.randomUUID());
  const provenanceReceiptsRef = useRef([]);

  const handleResetConversation = () => {
    setMessages([]);
    setMessage("");
    setStatus("idle");
    threadIdRef.current = crypto.randomUUID();
    provenanceReceiptsRef.current = [];
  };

  const handleSend = async () => {
    const currentInput = message.trim();
    if (!currentInput || !user) return;

    const userMsgObj = {
      id: crypto.randomUUID(),
      role: "user",
      content: currentInput,
      timestamp: new Date().toLocaleTimeString(),
    };

    const nextMessages = [...messages, userMsgObj];
    setMessages(nextMessages);
    setMessage("");
    setStatus("sending");

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session;

      // Extract a sanitized window of the last 6 messages (3 full turns)
      const recentHistory = messages.slice(-6).map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: typeof m.content === "string" ? m.content.slice(0, 1200) : "",
      }));

      const res = await supabase.functions.invoke("karishma-gateway", {
        body: {
          message: currentInput,
          history: recentHistory,
          thread_id: threadIdRef.current,
          provenance_receipts: provenanceReceiptsRef.current,
        },
        headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {},
      });

      let d = res.data || {};
      if (res.error) {
        try {
          if (res.error.context && typeof res.error.context.json === "function") {
            const errData = await res.error.context.json();
            if (errData && typeof errData === "object") {
              d = errData;
            }
          }
        } catch (_) {}
      }

      // Store any cryptographic provenance receipt returned by tool execution
      const receipt = d.provenance_receipt || d.tool_dispatch?.provenance_receipt;
      if (receipt && typeof receipt === "string") {
        provenanceReceiptsRef.current = [...provenanceReceiptsRef.current.slice(-4), receipt];
      }

      const pInfo = {
        provider: d.provider_used || "none",
        model: d.model,
        fallback: d.fallback_occurred,
        earliestRetry: d.earliest_retry_seconds,
      };

      let responseText = "";
      if (res.error || d.status === "graceful_failure" || d.status === "refusal") {
        responseText = d.text || d.error?.message || "Error from gateway — please retry.";
        setStatus("error");
      } else if (d.status === "success" || d.status === "confirmation_required") {
        responseText = d.text || "(no text returned)";
        setStatus("done");
      } else {
        responseText = d.text || "Unexpected response.";
        setStatus("done");
      }

      const assistantMsgObj = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: responseText,
        providerInfo: pInfo,
        timestamp: new Date().toLocaleTimeString(),
      };

      setMessages([...nextMessages, assistantMsgObj]);
    } catch (e) {
      const errorMsgObj = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: "Connection error — retry.",
        timestamp: new Date().toLocaleTimeString(),
      };
      setMessages([...nextMessages, errorMsgObj]);
      setStatus("error");
    }
  };

  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Karishma Clinical Chat</h1>
          {user ? (
            <p className="text-xs text-gray-500">Authenticated: {user.email}</p>
          ) : (
            <p className="text-xs text-red-600">Not authenticated. Please sign in.</p>
          )}
        </div>
        {messages.length > 0 && (
          <button
            onClick={handleResetConversation}
            type="button"
            className="text-xs bg-gray-100 hover:bg-gray-200 text-gray-700 px-3 py-1.5 rounded transition"
          >
            New question
          </button>
        )}
      </div>

      {/* Multi-turn Conversation Stream */}
      <div className="border rounded-lg p-4 bg-gray-50 min-h-[300px] max-h-[500px] overflow-y-auto mb-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center text-gray-400 py-12 text-sm">
            Ask a blood-donation, stock-availability, or clinical coordination question to start.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-lg p-3 text-sm ${
                  m.role === "user"
                    ? "bg-red-700 text-white whitespace-pre-wrap"
                    : "bg-white border text-gray-800 shadow-sm mo-static-markdown"
                }`}
              >
                {m.providerInfo?.provider && m.providerInfo.provider !== "none" && (
                  <div className="mb-2 text-[10px] font-semibold text-gray-400 border-b pb-1">
                    {m.providerInfo.fallback ? "🔄 Fallback: " : "⚡ Primary: "}
                    <span className="uppercase text-red-600 font-bold">{m.providerInfo.provider}</span>
                    {m.providerInfo.model && ` (${m.providerInfo.model})`}
                  </div>
                )}
                {m.role === "assistant"
                  ? renderFormattedMarkdown(m.content, { onNavigate: (url) => navigate(url) })
                  : m.content}
              </div>
              <span className="text-[10px] text-gray-400 mt-0.5 px-1">{m.timestamp}</span>
            </div>
          ))
        )}
        {status === "sending" && (
          <div className="text-xs text-gray-400 italic">Karishma is thinking...</div>
        )}
      </div>

      <div className="flex gap-2">
        <textarea
          className="flex-1 border rounded p-3 text-sm focus:outline-none focus:ring-1 focus:ring-red-600"
          rows={2}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              handleSend();
            }
          }}
          placeholder="Ask about blood stock, donor eligibility, or donation camps..."
        />
        <button
          onClick={handleSend}
          disabled={status === "sending" || !message.trim() || !user}
          className="bg-red-700 hover:bg-red-800 text-white px-5 py-2 rounded text-sm font-semibold disabled:opacity-50 transition self-end"
        >
          {status === "sending" ? "Sending..." : "Send"}
        </button>
      </div>
      <p className="text-xs text-gray-400 mt-2">
        Intelligent Gateway: Gemini 2.5 Flash → Groq (Llama 3.3 70B) → OpenRouter with Cryptographic Provenance
      </p>
    </div>
  );
}
