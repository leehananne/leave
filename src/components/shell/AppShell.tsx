"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { sgd, fmtDate, toISO, totalPrice } from "@/lib/domain";
import { isBooked, isPast, plannedTrips } from "@/lib/data/bookings";
import { tripHue } from "@/lib/data/repo";
import { useUpdates } from "@/lib/updates-store";
import { useSettings } from "@/lib/settings-store";
import { useTrips } from "@/lib/use-trips";
import { leavePicture } from "@/lib/use-leave";
import { leaveHeadline } from "@/components/leave/balance";
import { Banner, Button, Icon, LinkButton } from "@/components/ui";
import { useAuth } from "@/lib/auth";

/**
 * Responsive shell (design-brief.md → Responsive behaviour):
 * < 640 px single column with a floating tab bar; ≥ 640 px trip list beside the detail;
 * ≥ 1024 px trip detail adds the chat side panel (rendered by that page).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { auth } = useAuth();
  const { status, onboarded, saveFailed, retry } = useSettings();
  const bare = path.startsWith("/welcome");
  const gate = shellGate(auth.status, status, onboarded, bare);

  useEffect(() => {
    if (gate === "sign-in") router.replace("/welcome");
    else if (gate === "set-up") router.replace("/welcome?step=1");
  }, [gate, router]);

  if (gate !== "open") {
    return (
      <div className="lv-shell">
        <main className="lv-main lv-gate" id="main" aria-busy={gate !== "error"}>
          {gate === "error" ? (
            <Banner kind="error" icon="cloud-off" title="Couldn't load your settings"
              action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
              Check your connection.
            </Banner>
          ) : (
            <p className="caption sdw-muted">Loading…</p>
          )}
        </main>
      </div>
    );
  }

  return (
    <div className={bare ? "lv-shell lv-shell--bare" : "lv-shell"}>
      {!bare && <Sidebar path={path} />}
      <main className="lv-main" id="main">
        {saveFailed && (
          <div className="lv-savebar">
            <Banner kind="error" icon="cloud-off" action={<Button variant="secondary" size="sm" onClick={retry}>Try again</Button>}>
              Your last change isn&apos;t saved yet.
            </Banner>
          </div>
        )}
        {children}
      </main>
    </div>
  );
}

/**
 * What the shell shows. Signed out → /welcome (the proxy normally does this before the page loads; this catches
 * signing out). Signed in but setup not finished → onboarding. Sample-data mode (no Supabase) is always open.
 */
export function shellGate(
  auth: ReturnType<typeof useAuth>["auth"]["status"],
  settings: ReturnType<typeof useSettings>["status"],
  onboarded: boolean,
  onWelcome: boolean,
): "open" | "wait" | "error" | "sign-in" | "set-up" {
  if (auth === "off" || onWelcome) return "open";
  if (auth === "out") return "sign-in";
  if (auth === "loading" || settings === "loading") return "wait";
  if (settings === "error") return "error";
  return onboarded ? "open" : "set-up";
}

function Sidebar({ path }: { path: string }) {
  const { trips, now } = useTrips();
  const { settings } = useSettings();
  const ly = leavePicture(trips, settings, toISO(now));
  const { unread } = useUpdates();
  const today = toISO(now);
  const watching = plannedTrips(trips);
  const booked = trips.filter((t) => isBooked(t.trip, today)).sort((a, b) => a.trip.booking!.depart.localeCompare(b.trip.booking!.depart));
  const onTrip = trips.find((t) => path.startsWith(`/trips/${t.trip.id}`))?.trip;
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
            trip.status === "paused" ? "Paused" : best ? sgd(totalPrice(best), best.confidence === "indicative") : trip.fetchedAt || trip.noFaresReason ? "No flights" : "Not checked"))}
        {booked.length > 0 && <p className="overline sdw-muted" style={{ margin: "14px 12px 6px" }}>Booked</p>}
        {booked.map(({ trip }) =>
          item(`/trips/${trip.id}`, onTrip?.id === trip.id, `var(--sticker-${tripHue(trip)}-fill)`, trip.name, trip.booking ? fmtDate(trip.booking.depart).slice(4) : ""))}
        <p className="overline sdw-muted" style={{ margin: "14px 12px 6px" }}>More</p>
        <Link className="sdw-sidenav__item" href="/updates" aria-current={path === "/updates" ? "page" : undefined}><Icon name="bell" />Updates{unread > 0 && <span className="lv-count" aria-label={`${unread} new`}>{unread}</span>}</Link>
        <Link className="sdw-sidenav__item" href="/trips?tab=past" aria-current={path === "/trips" || (onTrip && isPast(onTrip, today)) ? "page" : undefined}><Icon name="calendar-days" />Booked &amp; past</Link>
        <Link className="sdw-sidenav__item" href="/settings" aria-current={path.startsWith("/settings") ? "page" : undefined}><Icon name="settings" />Settings</Link>
      </nav>
      <LinkButton href="/trips/new" variant="accent" icon="plus" style={{ alignSelf: "flex-start" }}>Add trip</LinkButton>
    </aside>
  );
}

/** Mobile floating tab bar + Add trip orb (Trips, Calendar, Chat). Hidden from bp-md. */
export function MobileDock({ current, calendarHref }: { current: "home" | "calendar" | "chat"; calendarHref?: string }) {
  const { trips } = useTrips();
  const first = plannedTrips(trips)[0];
  calendarHref ??= first ? `/trips/${first.trip.id}/calendar` : "/trips/new";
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
