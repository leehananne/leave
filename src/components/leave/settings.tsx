"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { num } from "@/lib/domain";
import { usePeople } from "@/lib/people-store";
import { useSettings } from "@/lib/settings-store";
import { useLeave } from "@/lib/use-leave";
import { SaturdayRow } from "@/components/leave/days-off";
import { AvatarStack } from "@/components/leave/people";
import { cx, Icon, Segmented, Switch } from "@/components/ui";

/** One settings screen: heading and button stay put, and only the middle scrolls if it has to (D-015). */
export function SubPage({ title, sub, back = { href: "/settings", label: "Settings" }, right, footer, bodyClass, children }: {
  title: string; sub?: string; back?: { href: string; label: string }; right?: ReactNode; footer?: ReactNode; bodyClass?: string; children: ReactNode;
}) {
  return (
    <div className="lv-page lv-fit lv-set">
      {/* The list is alongside from 1024px, so a screen straight off it needs no way back. */}
      <header className="lv-set__head" data-top={back.href === "/settings" || undefined}>
        <Link className="sdw-topbar__link lv-set__back" href={back.href}><Icon name="chevron-left" />{back.label}</Link>
        {right && <div className="lv-set__right">{right}</div>}
        <div className="lv-set__title">
          <h1 className="display-l">{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
      </header>
      <div className={cx("lv-fit__body", bodyClass)}>{children}</div>
      {footer && <div className="lv-actionbar">{footer}</div>}
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="lv-grp" aria-label={title}>
      <h2>{title}</h2>
      <div className="lv-box">{children}</div>
    </section>
  );
}

const Value = ({ children }: { children: ReactNode }) => (
  <span className="lv-setrow__value">{children}<Icon name="chevron-right" size="sm" className="lv-setrow__chev" /></span>
);

/** Everything there is to set. The page itself on a phone; beside the open screen from 1024px. */
export function SettingsList() {
  const path = usePathname();
  const { settings: s, update } = useSettings();
  const { daysLeftNow } = useLeave();
  const { others } = usePeople();
  const added = s.extraDaysOff.length + s.userHolidays.length;
  const left = Math.round(daysLeftNow * 2) / 2;
  const row = (href: string, label: string, value: ReactNode) => (
    <Link className="lv-setrow" href={href} aria-current={path.startsWith(href) || (path === "/settings" && href === "/settings/leave") ? "page" : undefined}>
      <span>{label}</span><Value>{value}</Value>
    </Link>
  );
  return (
    <div className="lv-page lv-fit lv-set">
      <header className="lv-set__head">
        <Link className="sdw-topbar__link lv-set__back lv-only-mobile" href="/"><Icon name="chevron-left" />Trips</Link>
        <div className="lv-set__title"><h1 className="display-l">Settings</h1></div>
      </header>
      <div className="lv-fit__body">
        <Group title="Your leave">
          {row("/settings/leave", "Annual leave", `${num(left)} ${left === 1 ? "day" : "days"} left`)}
          {row("/settings/days-off", "Extra days off", added ? `${added} added` : "None yet")}
          <SaturdayRow />
          <div className="lv-setrow" style={{ minHeight: 60 }}>
            <label htmlFor="ev">Evening departures are free<small>Fly after 7 pm, use no leave</small></label>
            <Switch id="ev" checked={s.departurePolicy === "evening"} onChange={(v) => update({ departurePolicy: v ? "evening" : "full" })} />
          </div>
        </Group>
        <Group title="Your trips">
          {row("/settings/what-matters", "What matters to you", null)}
          {row("/settings/airlines", "Airlines", `${s.allowlist.length} on`)}
          {row("/settings/people", "People you travel with", others.length ? <AvatarStack people={others} max={4} /> : "Add someone")}
        </Group>
        <Group title="App">
          <div className="lv-setrow">
            <span>Theme</span>
            <Segmented label="Theme" value={s.theme} onChange={(theme) => update({ theme })}
              options={[{ value: "auto", label: "Auto" }, { value: "light", label: "Light" }, { value: "dark", label: "Dark" }]} />
          </div>
          <Account />
        </Group>
      </div>
    </div>
  );
}

/** Who is signed in, and signing out. Hidden in sample-data mode (no Supabase). */
function Account() {
  const { auth, signOut } = useAuth();
  const router = useRouter();
  if (auth.status !== "in") return null;
  return (
    <div className="lv-setrow">
      <span className="lv-ellipsis">{auth.email}</span>
      <button type="button" className="sdw-topbar__link" style={{ flex: "none", color: "var(--ink)", textDecoration: "underline" }}
        onClick={async () => { await signOut(); router.replace("/welcome"); }}>Sign out</button>
    </div>
  );
}
