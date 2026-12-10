/**
 * Supabase project address and publishable key. Next.js inlines NEXT_PUBLIC_ values into the browser bundle
 * at build time, so they must be read as literal `process.env.NEXT_PUBLIC_…` expressions.
 * Without them (preview deploys, local dev without .env.local) the app runs on sample data with no sign-in.
 */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const AUTH_ENABLED = SUPABASE_URL !== "" && SUPABASE_KEY !== "";

/** Paths a signed-out visitor may open. Everything else sends them to /welcome. */
export const isPublicPath = (path: string) => path === "/welcome" || path.startsWith("/auth/");
