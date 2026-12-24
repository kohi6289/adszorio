import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { claimGuestOrders } from "@/lib/customer/auth";
import { safeNext } from "@/lib/customer/journey";
import { sessionClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "recovery", "email", "email_change", "invite", "magiclink"];

/**
 * Landing point for every sign-in link:
 *  - Google sign-in and default Supabase emails arrive with ?code=… (PKCE, same browser).
 *  - Custom email templates arrive with ?token_hash=…&type=… (works even in another browser or app).
 * On success the session cookie is set and the visitor goes on to ?next (same-site paths only).
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const recovery = type === "recovery" || url.searchParams.get("next") === "/account/reset-password";
  const next = recovery ? "/account/reset-password" : safeNext(url.searchParams.get("next"));
  const to = (path: string) => NextResponse.redirect(new URL(path, url.origin));

  // Provider errors (e.g. the person cancelled the Google screen, or a link expired).
  const providerError = url.searchParams.get("error_code") ?? url.searchParams.get("error");
  if (providerError) return to(`/login?error=${providerError === "otp_expired" ? "link-expired" : "cancelled"}`);

  const db = await sessionClient();
  if (code) {
    const { data, error } = await db.auth.exchangeCodeForSession(code);
    if (data.user) await claimGuestOrders(data.user);
    if (!error) return to(next === "/account" ? "/account?notice=signed-in" : next);
    console.error("[auth] code exchange failed", error.code, error.message);
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { data, error } = await db.auth.verifyOtp({ token_hash: tokenHash, type });
    if (data.user) await claimGuestOrders(data.user);
    if (!error) return to(recovery ? next : type === "signup" || type === "email" ? "/account?notice=email-confirmed" : next);
    console.error("[auth] otp verify failed", error.code, error.message);
  }
  return to(recovery ? "/forgot-password?error=link-expired" : "/login?error=link-expired");
}
