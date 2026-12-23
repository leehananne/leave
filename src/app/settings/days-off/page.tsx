"use client";

import { useState } from "react";
import { DaysOffList, KindSheet } from "@/components/leave/days-off";
import { SubPage } from "@/components/leave/settings";
import { Button } from "@/components/ui";

/** Settings · days off beyond annual leave and MOM's calendar (domain-rules.md §1.3–1.6). */
export default function DaysOffPage() {
  const [adding, setAdding] = useState(false);
  const add = () => setAdding(true);
  return (
    <SubPage title="Extra days off" sub="On top of annual leave and public holidays."
      right={<span className="lv-from-lg"><Button variant="primary" size="sm" icon="plus" onClick={add}>Add a day off</Button></span>}
      footer={<span className="lv-below-lg" style={{ flex: 1 }}><Button variant="primary" size="lg" block icon="plus" onClick={add}>Add a day off</Button></span>}>
      <DaysOffList />
      {adding && <KindSheet onClose={() => setAdding(false)} />}
    </SubPage>
  );
}
