import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The sign-in email's link, for when it's opened on the same device:
 * {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email
 * The 6-digit code in the same email works anywhere; this is the shortcut.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const to = url.clone();
  to.search = "";

  if (tokenHash && type) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      to.pathname = "/";
      return NextResponse.redirect(to);
    }
  }
  to.pathname = "/welcome";
  to.searchParams.set("link", "expired");
  return NextResponse.redirect(to);
}
