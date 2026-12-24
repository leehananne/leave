"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { use, useEffect, useMemo, useRef, useState } from "react";
import { toISO } from "@/lib/domain";
import { PLACES } from "@/lib/data/places";
import { getIntakeChat, getIntakeTrip } from "@/lib/data/repo";
import type { ChatMessage } from "@/lib/data/types";
import { checkTrip, matchPeople, mentionOf, newPerson } from "@/lib/intake/check";
import type { IntakeTurn, TripSoFar } from "@/lib/intake/intake";
import { usePeople } from "@/lib/people-store";
import { useSettings } from "@/lib/settings-store";
import { useTripStore } from "@/lib/trips-store";
import { TopBar } from "@/components/ui";
import { ChatThread, Composer, Typing } from "@/components/leave/chat";
import { TripSummaryCard } from "@/components/leave/trip-summary";

const GREETING: ChatMessage = {
  role: "claude",
  text: "Where would you like to go, and what for? Rough is fine.",
  quickReplies: ["Skiing in Hokkaido, about a week", "A long weekend at the beach", "Autumn leaves in Korea"],
};

const FAILED = "I couldn't get an answer. Check your connection and try again.";

/** The airports the browser knows without asking the server. */
const LISTED = new Map(PLACES.flatMap((p) => p.cities.flatMap((c) => c.codes.map((code) => [code, p.countryCode] as const))));

/**
 * Screen 2b · Add trip — in chat (requirements.md R1, D-018). Each message goes to POST /api/chat, which returns
 * Claude's reply and the trip so far. Once there's a place, the trip shows as a card whose lines can be changed in
 * place, and nothing is saved until the person confirms it. The conversation lives on this page only. ?q= starts the message.
 */
export default function AddChatPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = use(searchParams);
  const router = useRouter();
  const { save, sample } = useTripStore();
  const { settings } = useSettings();
  const [messages, setMessages] = useState<ChatMessage[]>(() => (sample ? getIntakeChat() : [GREETING]));
  const { others, status: peopleStatus, save: savePerson } = usePeople();
  const [trip, setTrip] = useState<TripSoFar | null>(() => (sample ? getIntakeTrip() : null));
  const [countries, setCountries] = useState<Record<string, string>>({});
  const [text, setText] = useState(q ?? "");
  const [busy, setBusy] = useState<"reply" | "save">();
  const [error, setError] = useState<string>();
  const body = useRef<HTMLDivElement>(null);
  const today = useMemo(() => toISO(new Date()), []);
  const check = trip && checkTrip(trip, { today, homeAirport: settings.homeAirport, maxStops: settings.maxStops, people: others }, (code) => countries[code] ?? LISTED.get(code));
  // Claude's reply already says what's wrong with its own turn; the card says it after a change by hand.
  const problem = check?.state === "invalid" && check.error !== messages[messages.length - 1]?.text ? check.error : undefined;

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight });
  }, [messages.length, busy]);

  // The keyboard makes the thread shorter: keep its last line where it was, just above the composer.
  useEffect(() => {
    const el = body.current;
    if (!el) return;
    let height = el.clientHeight;
    const watch = new ResizeObserver(() => {
      el.scrollTop += height - el.clientHeight;
      height = el.clientHeight;
    });
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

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
    // Someone picked or added on the card is only an id until here.
    const known = trip && { ...trip, people: matchPeople(trip.people, others).map((p) => (p.person ? mentionOf(p.person) : p.mention)) };
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: next.slice(-30).map((m) => ({ role: m.role, text: m.text })), trip: known }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<IntakeTurn> & { message?: string };
      if (!res.ok || !data.reply || !data.trip) return failed(data.message ?? FAILED);
      setMessages([...next, { role: "claude", text: data.reply, quickReplies: data.quickReplies?.length ? data.quickReplies : undefined }]);
      setTrip(data.trip);
      setCountries((known) => ({ ...known, ...data.countries }));
    } catch {
      failed(FAILED);
    } finally {
      setBusy(undefined);
    }
  };

  const change = (t: TripSoFar) => {
    setTrip(t);
    setError(undefined);
    // Its suggested answers were to a question the card may have just answered.
    setMessages((ms) => ms.map((m, i) => (i === ms.length - 1 && m.quickReplies ? { ...m, quickReplies: undefined } : m)));
  };

  const confirm = async () => {
    if (!trip || check?.state !== "ready" || busy) return;
    // Until they've loaded, everyone would look new and be saved twice.
    if (trip.people.length > 0 && peopleStatus !== "ready") return setError("Couldn't load the people you travel with. Try again in a moment.");
    setBusy("save");
    setError(undefined);
    const failed = (message: string) => {
      setBusy(undefined);
      setError(message);
    };
    const going = matchPeople(trip.people, others);
    const known = [...others];
    for (const g of going) {
      if (g.person) continue;
      const r = await savePerson(newPerson(g.mention, known));
      if (!r.ok) return failed(r.error);
      known.push(r.person);
      // Keep who was just saved, so trying again doesn't save them twice.
      g.mention = { ...g.mention, id: r.person.id };
      g.person = r.person;
      setTrip({ ...trip, people: going.map((x) => x.mention) });
    }
    const res = await save({ ...check.draft, people: going.flatMap((g) => g.person?.id ?? []) });
    if (!res.ok) return failed(res.error);
    router.push(`/trips/${res.id}/finding`);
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
        {trip?.name && check && (
          <TripSummaryCard key={messages.length} trip={trip} check={check} maxStops={settings.maxStops} error={problem} busy={!!busy} saving={busy === "save"}
            onChange={change} onSave={confirm} />
        )}
      </div>
      <div className="lv-intake__dock">
        {error && <p className="lv-add__error" role="alert">{error}</p>}
        <Composer id="intake-msg" placeholder={trip?.name ? "Or tell me what to change" : "e.g. a week of skiing in Feb"} onSend={send} busy={!!busy} text={text} onText={setText} />
      </div>
    </div>
  );
}
