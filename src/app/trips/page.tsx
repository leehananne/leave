import { TripsScreen } from "./trips-screen";

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  return <TripsScreen tab={tab === "past" ? "past" : "booked"} />;
}
