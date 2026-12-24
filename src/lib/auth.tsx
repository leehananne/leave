"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AUTH_ENABLED } from "@/lib/supabase/config";
import { supabaseBrowser } from "@/lib/supabase/browser";

/**
 * Who is signed in, for the browser. "off" when Supabase isn't configured (sample-data mode).
 * The proxy has already verified the session for the page request; this follows changes after load
 * (signing in or out, and token refreshes in another tab).
 */
export type AuthState =
  | { status: "off" }
  | { status: "loading" }
  | { status: "out" }
  | { status: "in"; userId: string; email: string };

export type SignInError = "not-invited" | "rate-limited" | "bad-email" | "bad-code" | "network" | "other";

interface Ctx {
  auth: AuthState;
  sendCode: (email: string) => Promise<SignInError | null>;
  verifyCode: (email: string, code: string) => Promise<SignInError | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<Ctx>({
  auth: { status: "off" },
  sendCode: async () => "other",
  verifyCode: async () => "other",
  signOut: async () => {},
});

/** Supabase auth errors → what the sign-in screen says. */
function classify(e: { status?: number; code?: string; message?: string; name?: string }): SignInError {
  const code = e.code ?? "";
  const msg = (e.message ?? "").toLowerCase();
  if (e.name === "AuthRetryableFetchError" || e.status === 0) return "network";
  if (e.status === 429 || code.startsWith("over_") || msg.includes("rate limit")) return "rate-limited";
  if (code === "otp_disabled" || code === "signup_disabled" || code === "user_not_found" || msg.includes("signups not allowed")) return "not-invited";
  if (code === "otp_expired" || msg.includes("token has expired")) return "bad-code"; // wrong, used or too old: Supabase doesn't say which
  if (code === "email_address_invalid" || msg.includes("invalid")) return "bad-email";
  return "other";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<AuthState>(AUTH_ENABLED ? { status: "loading" } : { status: "off" });

  useEffect(() => {
    if (!AUTH_ENABLED) return;
    const sb = supabaseBrowser();
    const apply = (user: { id: string; email?: string } | null | undefined) =>
      setAuth((prev) => {
        if (!user) return prev.status === "out" ? prev : { status: "out" };
        if (prev.status === "in" && prev.userId === user.id) return prev;
        return { status: "in", userId: user.id, email: user.email ?? "" };
      });
    sb.auth.getSession().then(({ data }) => apply(data.session?.user));
    const { data } = sb.auth.onAuthStateChange((_event, session) => apply(session?.user));
    return () => data.subscription.unsubscribe();
  }, []);

  const sendCode = useCallback(async (email: string) => {
    // shouldCreateUser: false — invite-only, so an unknown email gets an error instead of a new account.
    // Our template sends a code (D-028). Supabase's own has a link, which comes back to this address if its redirect list allows it.
    const { error } = await supabaseBrowser().auth.signInWithOtp({
      email, options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    return error ? classify(error) : null;
  }, []);

  const verifyCode = useCallback(async (email: string, code: string) => {
    const { error } = await supabaseBrowser().auth.verifyOtp({ email, token: code, type: "email" });
    return error ? classify(error) : null;
  }, []);

  const signOut = useCallback(async () => {
    await supabaseBrowser().auth.signOut({ scope: "local" });
    setAuth({ status: "out" });
  }, []);

  const value = useMemo(() => ({ auth, sendCode, verifyCode, signOut }), [auth, sendCode, verifyCode, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
