import { TripDetail, type TripSheet } from "./trip-detail";

const SHEETS: TripSheet[] = ["why", "manage", "booked", "booking"];

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ w?: string; sheet?: string }>;
}) {
  const { id } = await params;
  const { w, sheet } = await searchParams;
  const sel = Math.min(3, Math.max(1, Number(w) || 1));
  return <TripDetail id={id} selected={sel} sheet={SHEETS.find((s) => s === sheet)} />;
}
