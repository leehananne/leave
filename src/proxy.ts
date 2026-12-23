import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_ENABLED, SUPABASE_KEY, SUPABASE_URL, isPublicPath } from "@/lib/supabase/config";

/**
 * Runs before every page: refreshes the Supabase session (so people stay signed in) and sends anyone
 * signed out to /welcome (API routes excepted). Settings and first-run setup are checked in the app shell, not here.
 */
export async function proxy(request: NextRequest) {
  if (!AUTH_ENABLED) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(toSet, headers) {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  // Verifies the access token (refreshing it if it has expired). Don't put code between this and createServerClient.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims?.sub);

  // API routes answer for themselves (401 JSON, or the cron secret), so they're never redirected.
  const path = request.nextUrl.pathname;
  if (!signedIn && !isPublicPath(path) && !path.startsWith("/api/")) {
    const to = request.nextUrl.clone();
    // Supabase falls back to the Site URL when a link's own address isn't on its allow list, so a sign-in link
    // can land on any page. Hand it over instead of dropping it.
    const fromLink = to.searchParams.has("code") || to.searchParams.has("error_code");
    to.pathname = fromLink ? "/auth/confirm" : "/welcome";
    if (!fromLink) to.search = "";
    const redirect = NextResponse.redirect(to);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }
  return response;
}

export const config = {
  // Everything except Next's own assets and files with an extension (icons, the manifest, images).
  matcher: ["/((?!_next/static|_next/image|.*\\.[a-z0-9]+$).*)"],
};
