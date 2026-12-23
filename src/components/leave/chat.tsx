"use client";

import { useState, type ReactNode } from "react";
import type { ChatMessage } from "@/lib/data/types";
import { Icon } from "@/components/ui/Icon";

/** Chat log: the user's bubbles on inverse, the assistant's on sunken; quick replies as outline chips. */
export function ChatThread({ messages, onQuickReply, label = "Trip chat", trailing }: {
  messages: ChatMessage[]; onQuickReply?: (text: string) => void; label?: string; trailing?: ReactNode;
}) {
  return (
    <div className="sdw-chat" role="log" aria-live="polite" aria-label={label}>
      {messages.map((m, i) => (
        <div key={i} style={{ display: "contents" }}>
          <div className={`sdw-bubble sdw-bubble--${m.role}`}>{m.text}</div>
          {m.quickReplies && i === messages.length - 1 && (
            <div className="sdw-quick" role="group" aria-label="Suggested replies">
              {m.quickReplies.map((q) => (
                <button key={q} type="button" className="sdw-chip sdw-chip--outline" style={{ height: 36, padding: "0 14px", fontSize: 13 }} onClick={() => onQuickReply?.(q)}>
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
      {trailing}
    </div>
  );
}

/** Claude's side while a reply is on its way. */
export function Typing() {
  return <div className="sdw-bubble sdw-bubble--claude sdw-typing" role="img" aria-label="Claude is replying"><i /><i /><i /></div>;
}

/** Glass composer. Holds its own text, unless the page needs to fill it in (`text` + `onText`). `busy` blocks sending, not typing. */
export function Composer({ id, placeholder, onSend, busy = false, text: given, onText }: {
  id: string; placeholder: string; onSend: (text: string) => void; busy?: boolean; text?: string; onText?: (text: string) => void;
}) {
  const [own, setOwn] = useState("");
  const text = given ?? own, setText = onText ?? setOwn;
  return (
    <form
      className="sdw-composer sdw-glass"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy || !text.trim()) return;
        setText("");
        onSend(text.trim());
      }}
    >
      <label htmlFor={id} className="sdw-sr">Message</label>
      <input id={id} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" maxLength={2000} />
      <button type="submit" className="sdw-iconbtn sdw-iconbtn--primary sdw-iconbtn--sm" aria-label="Send" disabled={busy}>
        <Icon name="arrow-up" />
      </button>
    </form>
  );
}
