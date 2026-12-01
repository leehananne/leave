import { notFound } from "next/navigation";
import { getTrip } from "@/lib/data/repo";
import { TripDetail } from "./trip-detail";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ w?: string; sheet?: string }>;
}) {
  const { id } = await params;
  const { w, sheet } = await searchParams;
  if (!getTrip(id)) notFound();
  const sel = Math.min(3, Math.max(1, Number(w) || 1));
  return <TripDetail id={id} selected={sel} sheet={sheet === "why" || sheet === "manage" ? sheet : undefined} />;
}
