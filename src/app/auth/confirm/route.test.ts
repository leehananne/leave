import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthPKCECodeVerifierMissingError } from "@supabase/supabase-js";

const h = vi.hoisted(() => ({ exchange: vi.fn(), verify: vi.fn(), claims: null as { sub: string } | null }));
vi.mock("@/lib/supabase/server", () => ({ supabaseServer: async () => ({ auth: { exchangeCodeForSession: h.exchange, verifyOtp: h.verify } }) }));
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getClaims: async () => ({ data: { claims: h.claims } }) } }) }));
vi.mock("@/lib/supabase/config", async (actual) => ({ ...(await actual<object>()), AUTH_ENABLED: true }));

import { proxy } from "@/proxy";
import { GET } from "./route";

const target = (res: Response) => res.headers.get("location")?.replace("http://test", "");
const open = async (path: string) => target(await GET(new NextRequest(`http://test${path}`)));
const visit = async (path: string) => target(await proxy(new NextRequest(`http://test${path}`)));

describe("sign-in link", () => {
  beforeEach(() => {
    h.claims = null;
    h.exchange.mockReset().mockResolvedValue({ error: null });
    h.verify.mockReset().mockResolvedValue({ error: null });
  });

  it("signs in with the code from Supabase's own email", async () => {
    expect(await open("/auth/confirm?code=abc")).toBe("/");
    expect(h.exchange).toHaveBeenCalledWith("abc");
  });

  it("signs in with the token from our template", async () => {
    expect(await open("/auth/confirm?token_hash=t&type=email")).toBe("/");
    expect(h.verify).toHaveBeenCalledWith({ type: "email", token_hash: "t" });
  });

  it("says when the link was opened in another browser", async () => {
    h.exchange.mockResolvedValue({ error: new AuthPKCECodeVerifierMissingError() });
    expect(await open("/auth/confirm?code=abc")).toBe("/welcome?link=browser");
  });

  it("says when the link was used or is too old", async () => {
    h.exchange.mockResolvedValue({ error: new Error("invalid flow state") });
    expect(await open("/auth/confirm?code=abc")).toBe("/welcome?link=expired");
    expect(await open("/auth/confirm?error=access_denied&error_code=otp_expired")).toBe("/welcome?link=expired");
    expect(await open("/auth/confirm")).toBe("/welcome?link=expired");
  });

  it("is passed on when it lands on another page", async () => {
    expect(await visit("/?code=abc")).toBe("/auth/confirm?code=abc");
    expect(await visit("/?error=access_denied&error_code=otp_expired")).toBe("/auth/confirm?error=access_denied&error_code=otp_expired");
  });

  it("leaves other visits alone", async () => {
    expect(await visit("/trips/new?x=1")).toBe("/welcome");
    expect(await visit("/auth/confirm?code=abc")).toBeUndefined();
    h.claims = { sub: "u1" };
    expect(await visit("/?code=abc")).toBeUndefined();
  });
});
