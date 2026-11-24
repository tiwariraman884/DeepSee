"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { type AssistantMessage, type AssistantChartData } from "@/features/ai-assistant/assistant";
import { requestAssistant } from "@/features/ai-assistant/client";
import { MAX_QUERY_LENGTH } from "@/features/ai-assistant/schema";
import { ChatBubble } from "@/components/domain/ChatBubble";
import { Button } from "@/components/ui/Button";
import { ErrorState } from "@/components/ui/States";

const suggestions = [
  "Why is this area high risk?",
  "Show pollution trends",
  "Which species are endangered?",
  "What is the ocean health index?",
];

export function AssistantChat() {
  const [messages, setMessages] = useState<AssistantMessage[]>([
    {
      id: "init",
      role: "assistant",
      content:
        "Hello, I'm the DeepSea Guardian AI assistant. Ask me about pollution, biodiversity, alerts, drones, or ocean health.",
      timestamp: Date.now(),
    },
  ]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [erroredQuery, setErroredQuery] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || pending) return;
    const userMsg: AssistantMessage = {
      id: ***REMOVED***u-${Date.now()}***REMOVED***,
      role: "user",
      content: trimmed,
      timestamp: Date.now(),
    };
    const typingMsg: AssistantMessage = {
      id: ***REMOVED***b-${Date.now()}***REMOVED***,
      role: "assistant",
      content: "…",
      timestamp: Date.now(),
    };
    setMessages((m) => [...m, userMsg, typingMsg]);
    setInput("");
    setPending(true);
    setErroredQuery(null);
    setErrorMessage(null);
    try {
      const outcome = await requestAssistant(trimmed);
      if (outcome.ok) {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === typingMsg.id
              ? {
                  ...typingMsg,
                  content: outcome.result.answer,
                  chartData: outcome.result.chartData as AssistantChartData | undefined,
                }
              : msg
          )
        );
        return;
      }

      // Remove the placeholder and show WHY it failed (session, rate limit, …).
      setMessages((m) => m.filter((msg) => msg.id !== typingMsg.id));
      setErroredQuery(trimmed);
      setErrorMessage(outcome.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex h-[560px] flex-col">
      <div className="flex-1 space-y-3 overflow-y-auto p-1" role="log" aria-live="polite" aria-label="Assistant conversation">
        {messages.map((m) => (
          <ChatBubble key={m.id} role={m.role} content={m.content} chartData={m.chartData} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => send(s)}
            disabled={pending}
            className="rounded-full border border-white/10 px-3 py-1 text-xs text-text-muted transition-colors hover:bg-white/5 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {s}
          </button>
        ))}
        </div>
        {erroredQuery && (
          <div role="alert" className="mt-2">
            {errorMessage && (
              <p className="mb-1 text-xs text-danger">{errorMessage}</p>
            )}
            <ErrorState
              onRetry={() => {
                setErroredQuery(null);
                setErrorMessage(null);
                send(erroredQuery);
              }}
            />
          </div>
        )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-3 flex gap-2"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={MAX_QUERY_LENGTH}
          disabled={pending}
          placeholder="Ask about the ocean..."
          aria-label="Ask the assistant about the ocean"
          className="flex-1 rounded-control border border-white/10 bg-secondary px-4 py-2.5 text-sm text-text-primary outline-none placeholder:text-text-muted focus:border-accent disabled:opacity-50"
        />
        <Button type="submit" size="md" loading={pending} aria-label="Send message">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
