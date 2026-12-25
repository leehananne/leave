"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useAuth, type SignInError } from "@/lib/auth";
import { clearCodeLink, readCodeLink, readCodeSent, saveCodeSent } from "@/lib/code-sent";
import { Banner, Button } from "@/components/ui";

const MESSAGES: Record<SignInError, string> = {
  "not-invited": "Leave is invite-only, and that email isn't on the list.",
  "rate-limited": "Too many emails asked for. Wait a minute, then try again.",
  "bad-email": "That email address doesn't look right. Check it and try again.",
  "bad-code": "Wrong or expired code. Try again.",
  network: "Couldn't reach the server. Check your connection.",
  other: "Something went wrong. Try again.",
};
const RESEND_AFTER_S = 60;

/** Why a sign-in link didn't work: used or too old, or opened in a browser that didn't ask for it. */
export type LinkProblem = "expired" | "browser";
const LINK_MESSAGES: Record<LinkProblem, string> = {
  expired: "That sign-in link has expired or was already used. Ask for a code instead.",
  browser: "That link only works in the browser you asked for it from. Ask for a code instead.",
};

/**
 * Sign in with a code sent by email (D-028). Invite-only: no new accounts are made here.
 * The email's button opens this with the code filled in (D-032). It still takes a tap to sign in: mail scanners open
 * links too, and on an iPhone the link opens the browser, where the app on the home screen can't see it. That's what
 * Copy code is for.
 */
export function SignIn({ linkProblem }: { linkProblem?: LinkProblem }) {
  const { sendCode, verifyCode } = useAuth();
  // Only shown once the browser knows nobody is signed in, so reading storage here is safe.
  const [before] = useState(readCodeSent);
  const [link] = useState(readCodeLink);
  const [stage, setStage] = useState<"email" | "code">(link || before ? "code" : "email");
  const [email, setEmail] = useState((link ?? before)?.email ?? "");
  const [code, setCode] = useState(link?.code ?? "");
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError | null>(null);
  const [wait, setWait] = useState(() => (before ? Math.max(0, RESEND_AFTER_S - Math.floor((Date.now() - before.at) / 1000)) : 0));

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || !email.includes("@")) return;
    setBusy(true);
    setError(null);
    const err = await sendCode(email.trim());
    setBusy(false);
    if (err) return setError(err);
    clearCodeLink();
    saveCodeSent({ email: email.trim(), at: Date.now() });
    setStage("code");
    setCode("");
    setWait(RESEND_AFTER_S);
  };

  const verify = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || code.length < 6) return;
    setBusy(true);
    setError(null);
    const err = await verifyCode(email.trim(), code);
    setBusy(false);
    if (err) return setError(err);
    clearCodeLink();
    saveCodeSent(null); // the auth listener moves the welcome screen on
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch { /* not allowed here: the code is on screen to copy by hand */ }
  };

  const startOver = () => {
    clearCodeLink();
    saveCodeSent(null);
    setCode("");
    setStage("email");
    setError(null);
  };

  // While the email's code is still in the box and hasn't been turned down.
  const fromLink = link?.code === code && error !== "bad-code";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      {linkProblem && !error && stage === "email" && (
        <Banner kind="stale" icon="clock">{LINK_MESSAGES[linkProblem]}</Banner>
      )}
      {error && error !== "bad-code" && <Banner kind="error" icon="info">{MESSAGES[error]}</Banner>}

      {stage === "email" ? (
        <form onSubmit={send} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="sdw-field">
            <span className="sdw-field__label">Email</span>
            <input className="sdw-input" type="email" autoComplete="email" inputMode="email" required
              value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          <Button type="submit" variant="primary" size="lg" block icon="mail" disabled={busy || !email.includes("@")}>
            {busy ? "Sending…" : "Email me a code"}
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p role="status" className="lv-ellipsis" style={{ margin: 0, font: "400 15px/22px var(--font-sans)" }}>Code sent to <strong>{email}</strong></p>
          <label className="sdw-field">
            <span className="sdw-field__label">Code</span>
            {/* 10 is the longest Supabase can be set to send. */}
            <input className="sdw-input lv-otp" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" maxLength={10} required
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-invalid={error === "bad-code" || undefined} aria-describedby="code-hint" />
          </label>
          {/* One line either way, so a wrong code moves nothing. */}
          <p id="code-hint" role="status" className="caption" style={{ margin: "-4px 0 0", color: error === "bad-code" ? "var(--error-fg)" : "var(--ink-muted)" }}>
            {error === "bad-code" ? MESSAGES[error] : fromLink ? "Using the app? Paste it there instead." : "Not there in a minute? Check spam."}
          </p>
          <Button type="submit" variant="primary" size="lg" block disabled={busy || code.length < 6}>
            {busy ? "One moment…" : "Sign in"}
          </Button>
          <div className="sdw-row" style={{ justifyContent: "space-between", gap: 8 }}>
            <Button type="button" variant="ghost" size="sm" onClick={startOver}>Change email</Button>
            {fromLink ? (
              <Button type="button" variant="ghost" size="sm" icon={copied ? "check" : "copy"} onClick={copy}>{copied ? "Copied" : "Copy code"}</Button>
            ) : (
              <Button type="button" variant="ghost" size="sm" disabled={busy || wait > 0} onClick={() => send()}>
                {wait > 0 ? `New code in ${wait} s` : "New code"}
              </Button>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
