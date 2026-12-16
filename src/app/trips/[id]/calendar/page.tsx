import { CalendarScreen } from "./calendar-screen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CalendarScreen id={id} />;
}
