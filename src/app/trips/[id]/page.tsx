import { TripDetail } from "./trip-detail";

export default async function Page({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ w?: string; sheet?: string }>;
}) {
  const { id } = await params;
  const { w, sheet } = await searchParams;
  const sel = Math.min(3, Math.max(1, Number(w) || 1));
  return <TripDetail id={id} selected={sel} sheet={sheet === "why" || sheet === "manage" ? sheet : undefined} />;
}
