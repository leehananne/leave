import { ACTIVITIES } from "@/lib/data/goals";
import { AddTripPage } from "./add-trip-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ goal?: string; dest?: string; len?: string; edit?: string }> }) {
  const sp = await searchParams;
  const len = Math.round(Number(sp.len));
  return (
    <AddTripPage
      editId={sp.edit}
      dest={sp.dest ?? ""}
      preset={{
        goals: ACTIVITIES.filter((a) => a === sp.goal),
        min: len >= 2 && len <= 21 ? len : 5,
        max: len >= 2 && len <= 21 ? len : 8,
      }}
    />
  );
}
