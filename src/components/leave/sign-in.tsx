"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useAuth, type SignInError } from "@/lib/auth";
import { Banner, Button } from "@/components/ui";

const MESSAGES: Record<SignInError, string> = {
  "not-invited": "Leave is invite-only, and that email isn't on the list.",
  "rate-limited": "Too many emails asked for. Wait a minute, then try again.",
  "bad-code": "That code didn't work. Check it, or send a new one.",
  network: "Couldn't reach the server. Check your connection.",
  other: "Something went wrong. Try again.",
};
const RESEND_AFTER_S = 60;

/** Why a sign-in link didn't work: used or too old, or opened in a browser that didn't ask for it. */
export type LinkProblem = "expired" | "browser";
const LINK_MESSAGES: Record<LinkProblem, string> = {
  expired: "That sign-in link has expired or was already used. Ask for a new one.",
  browser: "Open the link in the same browser you asked for it from. Ask for a new one here.",
};

/**
 * Sign in by email (Supabase): the link in it, or its code. Supabase's own email has only the link; the code needs
 * our template (D-019). Invite-only: no new accounts are made here.
 */
export function SignIn({ linkProblem }: { linkProblem?: LinkProblem }) {
  const { sendCode, verifyCode } = useAuth();
  const [stage, setStage] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SignInError | null>(null);
  const [wait, setWait] = useState(0);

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
    setStage("code");
    setCode("");
    setWait(RESEND_AFTER_S);
  };

  const verify = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || code.length < 6) return;
    setBusy(true);
    setError(null);
    const err = await verifyCode(email.trim(), code);
    setBusy(false);
    if (err) setError(err);
    // On success the auth listener moves the welcome screen on.
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, width: "100%" }}>
      {linkProblem && !error && stage === "email" && (
        <Banner kind="stale" icon="clock">{LINK_MESSAGES[linkProblem]}</Banner>
      )}
      {error && <Banner kind="error" icon="info">{MESSAGES[error]}</Banner>}

      {stage === "email" ? (
        <form onSubmit={send} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label className="sdw-field">
            <span className="sdw-field__label">Email</span>
            <input className="sdw-input" type="email" autoComplete="email" inputMode="email" required
              value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          </label>
          <Button type="submit" variant="primary" size="lg" block icon="mail" disabled={busy || !email.includes("@")}>
            {busy ? "Sending…" : "Email me a sign-in link"}
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0, font: "400 15px/22px var(--font-sans)" }}>
            Check <strong>{email}</strong> and open the link in this browser. If it isn&apos;t there in a minute, check spam.
          </p>
          <label className="sdw-field">
            <span className="sdw-field__label">Or type the code, if the email has one</span>
            <input className="sdw-input lv-code" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]*" maxLength={10} required
              value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-invalid={error === "bad-code" || undefined} />
          </label>
          <Button type="submit" variant="primary" size="lg" block disabled={busy || code.length < 6}>
            {busy ? "Checking…" : "Sign in"}
          </Button>
          <div className="sdw-row" style={{ justifyContent: "space-between", gap: 8 }}>
            <Button type="button" variant="ghost" size="sm" onClick={() => { setStage("email"); setError(null); }}>Use another email</Button>
            <Button type="button" variant="ghost" size="sm" disabled={busy || wait > 0} onClick={() => send()}>
              {wait > 0 ? `Send again in ${wait} s` : "Send a new link"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
