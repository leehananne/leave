import { HomeScreen } from "./home-screen";

export default async function Page({ searchParams }: { searchParams: Promise<{ demo?: string }> }) {
  const { demo } = await searchParams;
  return <HomeScreen empty={demo === "empty"} />;
}
