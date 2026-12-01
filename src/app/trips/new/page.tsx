import { getTrip } from "@/lib/data/repo";
import type { Activity } from "@/lib/data/types";
import { AddTripForm } from "./add-trip-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ goal?: string; dest?: string; len?: string; edit?: string }> }) {
  const sp = await searchParams;
  const editing = sp.edit ? getTrip(sp.edit) : undefined;
  return (
    <AddTripForm
      editId={editing?.id}
      initial={{
        dest: editing?.name ?? sp.dest ?? "Japan",
        goal: (editing?.activity ?? (sp.goal as Activity | undefined) ?? "foliage"),
        min: editing ? Math.min(...editing.lengths) : Number(sp.len) || 5,
        max: editing ? Math.max(...editing.lengths) : Number(sp.len) || 8,
      }}
    />
  );
}
