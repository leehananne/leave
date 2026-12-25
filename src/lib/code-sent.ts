/** How long a sign-in code works (Supabase's default). */
export const CODE_LASTS_MS = 60 * 60 * 1000;
const KEY = "leave.code-sent";

export interface CodeSent { email: string; at: number }

/** The saved note, if its code could still work. */
export function parseCodeSent(raw: string | null, now: number): CodeSent | null {
  try {
    const v = JSON.parse(raw ?? "null") as Partial<CodeSent> | null;
    if (typeof v?.email !== "string" || typeof v.at !== "number") return null;
    return v.at <= now && now - v.at < CODE_LASTS_MS ? { email: v.email, at: v.at } : null;
  } catch {
    return null;
  }
}

export interface CodeLink { email: string; code: string }

/**
 * The email's button opens /welcome#otp=…&email=… (D-032). After the #, neither is sent to a server or logged. Not called
 * `code`: Supabase would take that for one of its own links.
 */
export function parseCodeLink(hash: string): CodeLink | null {
  const q = new URLSearchParams(hash.replace(/^#/, ""));
  const code = q.get("otp") ?? "", email = (q.get("email") ?? "").replace(/ /g, "+"); // a bare + reads as a space
  return /^\d{6,10}$/.test(code) && email.includes("@") ? { email, code } : null;
}
export const readCodeLink = () => parseCodeLink(window.location.hash);
/** Once it's used or replaced, so a reload doesn't bring it back. */
export function clearCodeLink() {
  if (readCodeLink()) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
}

// Phones often reload the app while you're in your email, so where the code went is kept in this browser.
export function readCodeSent(): CodeSent | null {
  try { return parseCodeSent(localStorage.getItem(KEY), Date.now()); } catch { return null; }
}
export function saveCodeSent(sent: CodeSent | null) {
  try {
    if (sent) localStorage.setItem(KEY, JSON.stringify(sent));
    else localStorage.removeItem(KEY);
  } catch { /* private window: the code still works, unless the page reloads */ }
}
