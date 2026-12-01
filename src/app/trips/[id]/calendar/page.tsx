import { notFound } from "next/navigation";
import { getTrip } from "@/lib/data/repo";
import { CalendarScreen } from "./calendar-screen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!getTrip(id)) notFound();
  return <CalendarScreen id={id} />;
}
