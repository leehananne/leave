import { Onboarding } from "./onboarding";

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const { step } = await searchParams;
  return <Onboarding initialStep={Math.min(2, Math.max(0, Number(step) || 0))} />;
}
