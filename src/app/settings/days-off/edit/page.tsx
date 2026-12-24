"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DayOffForm } from "@/components/leave/days-off";

/** Settings · add or change one day off: `?kind=` for a new one, `?id=` or `?holiday=` for one that's there. */
export default function EditDayOffPage() {
  return <Suspense><FromLink /></Suspense>;
}

function FromLink() {
  const q = useSearchParams();
  return <DayOffForm key={q.toString()} kind={q.get("kind")} id={q.get("id")} holiday={q.get("holiday")} />;
}
