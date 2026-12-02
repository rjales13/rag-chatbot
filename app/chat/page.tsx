"use client";

import Link from "next/link";
import { useState } from "react";

type Source = { number: number; documentId: string; filename: string; page: number };
type Message = { role: "user" | "assistant"; text: string; sources?: Source[] };

export default function ChatPage() {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function send(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = question.trim();
    if (!text || pending) return;
    setMessages((current) => [...current, { role: "user", text }]);
    setQuestion("");
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: text }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessages((current) => [...current, { role: "assistant", text: data.answer, sources: data.sources }]);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not answer your question.");
      setQuestion(text);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <div className="eyebrow">Your research assistant</div>
      <h1>Chat with your PDFs</h1>
      <p className="subtitle">Ask a question and find answers in your documents.</p>
      <div className="card chat-card">
        <div className="messages" aria-live="polite">
          {messages.length === 0 && (
            <div className="welcome">
              <div className="welcome-icon">✦</div>
              <h2>What would you like to know?</h2>
              <p>Answers are based on your ready documents. <Link className="text-link" href="/documents">Upload a PDF</Link> to get started.</p>
            </div>
          )}
          {messages.map((message, index) => (
            <div key={index} className={`message ${message.role}`}>
              {message.text}
              {message.sources && message.sources.length > 0 && (
                <ul className="sources" aria-label="Sources">
                  {message.sources.map((source) => (
                    <li key={source.number}>
                      <a href={`/api/documents/${source.documentId}/file#page=${source.page}`} target="_blank" rel="noreferrer">
                        [{source.number}] {source.filename}, page {source.page} ↗
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          {pending && <div className="message assistant">Searching your documents...</div>}
        </div>
        {error && <div className="error" role="alert">{error}</div>}
        <form className="composer" onSubmit={send}>
          <textarea aria-label="Your question" placeholder="Ask a question about your documents..." value={question} onChange={(event) => setQuestion(event.target.value)} maxLength={2000} rows={1} required />
          <button className="primary" type="submit" disabled={pending || !question.trim()}>{pending ? "Thinking..." : "Send"}</button>
        </form>
      </div>
      <p className="hint">Each question is searched independently. Check citations for accuracy.</p>
    </>
  );
}
