"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SettingsList } from "@/components/leave/settings";

/** The list and the open screen. A phone shows one of them; from 1024px they sit side by side (app.css → Settings). */
export default function SettingsLayout({ children }: { children: ReactNode }) {
  return (
    <div className="lv-settings" data-root={usePathname() === "/settings" || undefined}>
      <aside className="lv-settings__list" aria-label="Settings"><SettingsList /></aside>
      <div className="lv-settings__detail">{children}</div>
    </div>
  );
}
