import { Doodle, LinkButton } from "@/components/ui";

export default function NotFound() {
  return (
    <div className="lv-page">
      <div className="sdw-empty">
        <Doodle name="confused-emoji" size={120} />
        <h1 className="sdw-empty__title">Not here</h1>
        <p className="sdw-empty__body">That trip doesn&apos;t exist, or it was deleted.</p>
        <LinkButton href="/" variant="primary">Back to trips</LinkButton>
      </div>
    </div>
  );
}
