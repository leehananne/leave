import { notFound } from "next/navigation";
import { getTrip } from "@/lib/data/repo";
import { FindingScreen } from "./finding-screen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!getTrip(id)) notFound();
  return <FindingScreen id={id} />;
}
