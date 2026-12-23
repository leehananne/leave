"use client";

import { useSettings } from "@/lib/settings-store";
import { AirlinePicker } from "@/components/leave/airlines";
import { SubPage } from "@/components/leave/settings";

/** Settings · the airlines flights are looked up on. Changes save as they're made. */
export default function AirlinesPage() {
  const { settings } = useSettings();
  return (
    <SubPage title="Airlines you&apos;ll fly" right={<span className="caption sdw-muted">{settings.allowlist.length} on</span>} bodyClass="lv-airlines-body">
      <AirlinePicker />
    </SubPage>
  );
}
