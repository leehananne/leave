"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { fmtRange, hueFor, num, toISO } from "@/lib/domain";
import { ACTIVITY_ICON, ACTIVITY_LABEL, getIntakeChat } from "@/lib/data/repo";
import { draftTrip, type TripDraft } from "@/lib/data/trip-draft";
import type { ChatMessage } from "@/lib/data/types";
import type { IntakeTurn, TripSoFar } from "@/lib/intake/intake";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { TopBar } from "@/components/ui";
import { ChatThread, Composer, TripSummaryCard, Typing } from "@/components/leave/chat";
import { DestinationStamp } from "@/components/leave/identity";
import { flightsLabel, lengthLabel, rangeLabel } from "@/components/leave/trips";

const GREETING: ChatMessage = {
  role: "claude",
  text: "Where would you like to go, and what for? Rough is fine.",
  quickReplies: ["Skiing in Hokkaido, about a week", "A long weekend at the beach", "Autumn leaves in Korea"],
};

const FAILED = "I couldn't get an answer. Check your connection and try again.";

/** The seeded transcript's trip, for sample-data mode. */
function sampleDraft(): TripDraft | null {
  const r = draftTrip({ dest: "Japan", picked: ["Tokyo", "Osaka"], activity: "foliage", when: "best", months: [], min: 5, max: 8 }, toISO(new Date()));
  return r.ok ? r.draft : null;
}

/**
 * Screen 2b · Add trip — in chat (requirements.md R1, D-018). Each message goes to POST /api/chat, which returns
 * Claude's reply and, once the trip is complete and checked, a draft. The draft shows as a summary card, and
 * nothing is saved until the person confirms it. The conversation lives on this page only.
 */
export default function AddChatPage() {
  const router = useRouter();
  const { save, sample } = useTripStore();
  const { settings } = useSettings();
  const [messages, setMessages] = useState<ChatMessage[]>(() => (sample ? getIntakeChat() : [GREETING]));
  const [trip, setTrip] = useState<TripSoFar | null>(null);
  const [draft, setDraft] = useState<TripDraft | null>(() => (sample ? sampleDraft() : null));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"reply" | "save">();
  const [error, setError] = useState<string>();
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight });
  }, [messages, busy]);

  const send = async (said: string) => {
    if (busy) return;
    const before = messages;
    const next: ChatMessage[] = [...messages, { role: "me", text: said }];
    setMessages(next);
    setBusy("reply");
    setError(undefined);
    // Undo the message and hand its text back, so trying again is one tap.
    const failed = (message: string) => {
      setMessages(before);
      setText((typed) => typed || said);
      setError(message);
    };
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-30).map((m) => ({ role: m.role, text: m.text })), trip }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<IntakeTurn> & { message?: string };
      if (!res.ok || !data.reply || !data.trip) return failed(data.message ?? FAILED);
      setMessages([...next, { role: "claude", text: data.reply, quickReplies: data.quickReplies?.length ? data.quickReplies : undefined }]);
      setTrip(data.trip);
      setDraft(data.draft ?? null);
    } catch {
      failed(FAILED);
    } finally {
      setBusy(undefined);
    }
  };

  const confirm = async () => {
    if (!draft || busy) return;
    setBusy("save");
    setError(undefined);
    const res = await save(draft);
    if (res.ok) return router.push(`/trips/${res.id}/finding`);
    setBusy(undefined);
    setError(res.error);
  };

  /** A row's Edit starts the sentence; the person finishes it. */
  const startWith = (words: string) => () => {
    setText(words);
    document.getElementById("intake-msg")?.focus();
  };

  return (
    <div className="lv-page lv-fit lv-intake">
      <TopBar
        back={{ href: "/", label: "Cancel", chevron: false }}
        title="New trip"
        right={<Link className="sdw-topbar__link" href="/trips/new">Use form</Link>}
      />
      <div className="lv-fit__body lv-intake__body" ref={body} tabIndex={-1}>
        {/* The tapped reply disappears, so focus moves to the thread rather than getting lost. */}
        <ChatThread messages={messages} onQuickReply={(q) => { body.current?.focus(); void send(q); }} trailing={busy === "reply" && <Typing />} />
        {draft && (
          <TripSummaryCard
            stamp={<DestinationStamp name={draft.name} motif={ACTIVITY_ICON[draft.activity]} hue={hueFor(draft.countryCode)} size="sm" filled />}
            overline="Check this before I search"
            title={`${draft.name} · ${ACTIVITY_LABEL[draft.activity].toLowerCase()}`}
            rows={[
              { label: "Airports", value: draft.airports.join(" · "), onEdit: startWith("Fly into ") },
              { label: "Days away", value: draft.maxLeave == null ? lengthLabel(draft) : `${lengthLabel(draft)} · ≤${num(draft.maxLeave)} leave`, onEdit: startWith("Make it ") },
              { label: "When", value: trip?.dates ? fmtRange(draft.earliest, draft.latest, true) : rangeLabel(draft), onEdit: startWith("Leave in ") },
              { label: "Flights", value: flightsLabel({ cabin: draft.cabin ?? "economy", maxStops: draft.maxStops ?? settings.maxStops }), onEdit: startWith("For flights, ") },
            ]}
            action={
              <button type="button" className="sdw-btn sdw-btn--primary sdw-btn--block" style={{ marginTop: 6 }} onClick={confirm} disabled={!!busy}>
                {busy === "save" ? "Saving…" : "Save and find dates"}
              </button>
            }
          />
        )}
      </div>
      <div className="lv-intake__dock">
        {error && <p className="lv-add__error" role="alert">{error}</p>}
        <Composer id="intake-msg" placeholder={draft ? "Change anything, e.g. max 3 leave days" : "e.g. a week of skiing in Feb"} onSend={send} busy={!!busy} text={text} onText={setText} />
      </div>
    </div>
  );
}
