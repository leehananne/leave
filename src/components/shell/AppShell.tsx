"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { sgd, fmtDate, toISO, totalPrice } from "@/lib/domain";
import { tripHue } from "@/lib/data/repo";
import { useSettings } from "@/lib/settings-store";
import { useTrips } from "@/lib/use-trips";
import { leavePicture } from "@/lib/use-leave";
import { leaveHeadline } from "@/components/leave/balance";
import { Icon, LinkButton } from "@/components/ui";

/**
 * Responsive shell (design-brief.md → Responsive behaviour):
 * < 640 px single column with a floating tab bar; ≥ 640 px trip list beside the detail;
 * ≥ 1024 px trip detail adds the chat side panel (rendered by that page).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const bare = path.startsWith("/welcome");
  return (
    <div className="lv-shell">
      {!bare && <Sidebar path={path} />}
      <main className="lv-main" id="main">{children}</main>
    </div>
  );
}

function Sidebar({ path }: { path: string }) {
  const { trips, now } = useTrips();
  const { settings } = useSettings();
  const ly = leavePicture(trips, settings, toISO(now));
  const watching = trips.filter((t) => t.trip.status === "watching");
  const booked = trips.filter((t) => t.trip.status === "booked");
  const item = (href: string, active: boolean, swatch: string, label: string, meta: string) => (
    <Link key={href} className="sdw-sidenav__item" href={href} aria-current={active ? "page" : undefined}>
      <span className="sdw-swatch" style={{ background: swatch }} />
      {label}
      <span className="sdw-muted" style={{ marginLeft: "auto", fontSize: 12 }}>{meta}</span>
    </Link>
  );
  return (
    <aside className="lv-side" aria-label="Trips">
      <Link href="/" className="lv-brand">Leave</Link>
      <div style={{ background: "var(--sticker-sky-fill)", color: "var(--sticker-sky-ink)", borderRadius: 20, padding: "14px 16px" }}>
        <div className="lv-leavecard__over">{ly.year} leave</div>
        <div style={{ font: "600 20px/26px var(--font-sans)", fontVariantNumeric: "tabular-nums" }}>{leaveHeadline(ly.balance)}</div>
      </div>
      <nav className="sdw-sidenav" aria-label="Your trips">
        <p className="overline sdw-muted" style={{ margin: "4px 12px 6px" }}>Watching</p>
        {watching.map(({ trip, best }) =>
          item(`/trips/${trip.id}`, path.startsWith(`/trips/${trip.id}`), `var(--sticker-${tripHue(trip)}-fill)`, trip.name,
            best ? sgd(totalPrice(best), best.confidence === "indicative") : "No fares"))}
        {booked.length > 0 && <p className="overline sdw-muted" style={{ margin: "14px 12px 6px" }}>Booked</p>}
        {booked.map(({ trip }) =>
          item("/trips?tab=booked", false, `var(--sticker-${tripHue(trip)}-fill)`, trip.name, trip.booking ? fmtDate(trip.booking.depart).slice(4) : ""))}
        <p className="overline sdw-muted" style={{ margin: "14px 12px 6px" }}>More</p>
        <Link className="sdw-sidenav__item" href="/updates" aria-current={path === "/updates" ? "page" : undefined}><Icon name="message-circle" />Updates</Link>
        <Link className="sdw-sidenav__item" href="/trips?tab=past" aria-current={path === "/trips" ? "page" : undefined}><Icon name="calendar-days" />Booked &amp; past</Link>
        <Link className="sdw-sidenav__item" href="/settings" aria-current={path === "/settings" ? "page" : undefined}><Icon name="settings" />Settings</Link>
      </nav>
      <LinkButton href="/trips/new" variant="accent" icon="plus" style={{ alignSelf: "flex-start" }}>Add trip</LinkButton>
    </aside>
  );
}

/** Mobile floating tab bar + Add trip orb (Home, Trips, Updates). Hidden from bp-md. */
export function MobileDock({ current, calendarHref }: { current: "home" | "calendar" | "chat"; calendarHref: string }) {
  const tab = (key: typeof current, href: string, icon: string, label: string) => (
    <Link className="sdw-tabbar__item" href={href} aria-current={current === key ? "page" : undefined} aria-label={label}>
      <Icon name={icon} />
    </Link>
  );
  return (
    <div className="lv-dock lv-only-mobile">
      <nav className="sdw-tabbar sdw-glass" aria-label="Main">
        {tab("home", "/", "house", "Trips")}
        {tab("calendar", calendarHref, "calendar-days", "Calendar")}
        {tab("chat", "/trips/new/chat", "message-circle", "Chat")}
      </nav>
      <Link className="sdw-orb" href="/trips/new" aria-label="Add trip" style={{ width: 76, height: 76, fontSize: 13 }}>
        <Icon name="plus" size="lg" />
        Add trip
      </Link>
    </div>
  );
}
