"use client";

import Link from "next/link";
import { useState } from "react";
import { getIntakeChat } from "@/lib/data/repo";
import type { ChatMessage } from "@/lib/data/types";
import { TopBar } from "@/components/ui";
import { DestinationStamp } from "@/components/leave/identity";
import { ChatThread, Composer, TripSummaryCard } from "@/components/leave/chat";

/**
 * Screen 2b · Add trip — chat first. The chat is a thin intake layer (requirements.md R1):
 * it ends in an editable summary card and saves on confirm. Today it replays a seeded transcript;
 * the Claude tool-use route (create_trip, update_trip, …) replaces `reply` below.
 */
export default function AddChatPage() {
  const [messages, setMessages] = useState<ChatMessage[]>(getIntakeChat);
  const reply = (text: string) =>
    setMessages((m) => [...m, { role: "me", text }, { role: "claude", text: "I can't change the summary yet: the chat isn't connected to Claude in this build. Use Edit on a row instead." }]);

  return (
    <div className="lv-page lv-page--tight" style={{ paddingBottom: 120 }}>
      <TopBar
        back={{ href: "/", label: "Cancel", chevron: false }}
        title="New trip"
        right={<Link className="sdw-topbar__link" href="/trips/new">Use form</Link>}
      />
      <ChatThread messages={messages} onQuickReply={reply} />
      <TripSummaryCard
        stamp={<DestinationStamp name="Japan" motif="leaf" hue="red" size="sm" filled />}
        overline="Check this before I search"
        title="Japan for foliage"
        rows={[
          { label: "Airports", value: "HND · NRT · KIX", editHref: "/trips/new?dest=Japan" },
          { label: "Days off", value: "5–8 days", editHref: "/trips/new?dest=Japan" },
          { label: "When", value: "Best season · Oct–Dec 2027", editHref: "/trips/new?dest=Japan" },
          { label: "Flights", value: "Economy · ≤1 stop · evenings OK", editHref: "/settings" },
        ]}
        action={<Link className="sdw-btn sdw-btn--primary sdw-btn--block" href="/trips/new?dest=Japan&goal=foliage" style={{ marginTop: 6 }}>Review and save</Link>}
      />
      <div className="lv-composer-dock">
        <Composer id="intake-msg" placeholder="Change anything, e.g. max 3 leave days" onSend={reply} />
      </div>
    </div>
  );
}
