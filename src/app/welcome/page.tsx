import { Onboarding } from "./onboarding";
import { LAST } from "./steps";

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string; link?: string }> }) {
  const { step, link } = await searchParams;
  return <Onboarding initialStep={Math.min(LAST, Math.max(0, Number(step) || 0))} linkProblem={link === "expired" || link === "browser" ? link : undefined} />;
}
