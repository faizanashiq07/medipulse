"use client";

import { memo } from "react";
import {
  ArrowUpRight,
  CircleAlert,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { useMedipulse } from "@/hooks/use-medipulse";

const suggestedQuestions = [
  "Which medicines are at risk?",
  "Can we transfer any surplus?",
  "How many centres are tracked?",
  "Amoxicillin at Riverside",
];

function AssistantView() {
  const { chatMessages, chatInput, setChatInput, sendQuestion } = useMedipulse();
  return (
    <section className="assistant-layout">
      <div className="surface-card assistant-chat-card">
        <div className="assistant-chat-heading">
          <span className="assistant-avatar">
            <Sparkles size={19} />
          </span>
          <div>
            <strong>Pulse inventory assistant</strong>
            <small>
              <span className="online-dot" /> Rule-based · uses saved workspace data
            </small>
          </div>
          <span className="privacy-chip">
            <ShieldCheck size={13} /> On-device data
          </span>
        </div>
        <div className="chat-messages" aria-live="polite">
          {chatMessages.map((message, index) => (
            <div
              className={`chat-message ${message.role === "user" ? "chat-user" : ""}`}
              key={`${message.role}-${index}`}
            >
              <span className={`chat-avatar ${message.role === "user" ? "chat-user-avatar" : ""}`}>
                {message.role === "user" ? "A" : <Sparkles size={15} />}
              </span>
              <div className="chat-bubble">
                <span className="chat-sender">{message.role === "user" ? "You" : "Pulse"}</span>
                <p>{message.text}</p>
              </div>
            </div>
          ))}
        </div>
        <form
          className="chat-form"
          onSubmit={(event) => {
            event.preventDefault();
            sendQuestion(chatInput);
          }}
        >
          <input
            aria-label="Ask the inventory assistant"
            maxLength={300}
            value={chatInput}
            onChange={(event) => setChatInput(event.target.value)}
            placeholder="Ask about stock, risk, or transfers…"
          />
          <button
            type="submit"
            className="send-button"
            aria-label="Send message"
            disabled={!chatInput.trim()}
          >
            <Send size={17} />
          </button>
        </form>
        <div className="chat-disclaimer">
          <CircleAlert size={13} />
          Inventory support only — not for clinical or prescribing advice.
        </div>
      </div>
      <aside className="assistant-side">
        <div className="surface-card quick-questions">
          <div className="quick-heading">
            <MessageCircle size={17} />
            <strong>Try asking</strong>
          </div>
          {suggestedQuestions.map((question) => (
            <button key={question} onClick={() => sendQuestion(question)}>
              {question}
              <ArrowUpRight size={14} />
            </button>
          ))}
        </div>
        <div className="assistant-note">
          <span className="note-spark">
            <Zap size={16} />
          </span>
          <strong>Transparent by design</strong>
          <p>
            Pulse runs locally in your browser and uses explicit inventory rules. No external AI
            service is connected.
          </p>
        </div>
      </aside>
    </section>
  );
}

export default memo(AssistantView);
