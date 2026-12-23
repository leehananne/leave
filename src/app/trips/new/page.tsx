import type { Activity } from "@/lib/data/types";
import { AddTripPage } from "./add-trip-form";

const GOALS: Activity[] = ["foliage", "skiing", "beach", "food", "city", "hiking"];

export default async function Page({ searchParams }: { searchParams: Promise<{ goal?: string; dest?: string; len?: string; edit?: string }> }) {
  const sp = await searchParams;
  const len = Math.round(Number(sp.len));
  return (
    <AddTripPage
      editId={sp.edit}
      preset={{
        dest: sp.dest ?? "",
        goal: GOALS.includes(sp.goal as Activity) ? (sp.goal as Activity) : "foliage",
        min: len >= 2 && len <= 21 ? len : 5,
        max: len >= 2 && len <= 21 ? len : 8,
      }}
    />
  );
}
