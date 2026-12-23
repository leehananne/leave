import { FindingScreen } from "./finding-screen";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FindingScreen id={id} />;
}
