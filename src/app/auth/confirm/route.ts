import { isAuthPKCECodeVerifierMissingError, type EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * Where a sign-in link lands. Our email has a code and no link (D-028); this is for the links Supabase can still send:
 * - ?code=…  Supabase's own email. Works only in the browser that asked for it, which holds the other half in a cookie.
 * - ?token_hash=…&type=email  a template with a token link. Works in any browser.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const to = url.clone();
  to.search = "";

  let problem = "expired";
  if (code || (tokenHash && type)) {
    const { auth } = await supabaseServer();
    const { error } = code ? await auth.exchangeCodeForSession(code) : await auth.verifyOtp({ type: type!, token_hash: tokenHash! });
    if (!error) {
      to.pathname = "/";
      return NextResponse.redirect(to);
    }
    if (isAuthPKCECodeVerifierMissingError(error)) problem = "browser";
  }
  to.pathname = "/welcome";
  to.searchParams.set("link", problem);
  return NextResponse.redirect(to);
}
