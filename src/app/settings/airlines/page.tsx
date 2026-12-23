"use client";

import { useSettings } from "@/lib/settings-store";
import { TopBar } from "@/components/ui";
import { AirlinePicker } from "@/components/leave/airlines";

/** Settings · the airlines flights are looked up on. Changes save as they're made. */
export default function AirlinesPage() {
  const { settings } = useSettings();
  return (
    <div className="lv-page lv-fit lv-add">
      <TopBar back={{ href: "/settings", label: "Settings" }} right={<span className="caption sdw-muted">{settings.allowlist.length} on</span>} />
      <h1 className="display-l" style={{ margin: "0 0 8px" }}>Airlines you&apos;ll fly</h1>
      <div className="lv-fit__body lv-airlines-body">
        <AirlinePicker />
      </div>
    </div>
  );
}
