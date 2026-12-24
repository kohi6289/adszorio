import "server-only";
import type { User } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { hasSupabase, supabaseAnonKey, supabaseUrl } from "@/lib/supabase/env";
import { sessionClient } from "@/lib/supabase/server";
import { serviceClient } from "@/lib/supabase/service";

/** The signed-in customer, or null. getUser() checks the session with Supabase, so it can be trusted. */
export const getCustomer = cache(async (): Promise<User | null> => {
  if (!hasSupabase()) return null;
  const db = await sessionClient();
  const { data: { user } } = await db.auth.getUser();
  return user ?? null;
});

/** Gate for every /account page and customer action. */
export async function requireCustomer(next = "/account"): Promise<User> {
  const user = await getCustomer();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

/** Cheap check for the site header: is there a Supabase session cookie? Not proof of anything, display only. */
export async function hasSessionCookie() {
  return (await cookies()).getAll().some((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name));
}

/**
 * Links guest orders placed with this email to the account. Only for VERIFIED emails: Google sign-ins are
 * verified by Google, email sign-ups once they click the confirmation link. Without this check anyone could
 * sign up with someone else's email and see their orders. (Keep "Confirm email" ON in Supabase Auth.)
 */
export const claimGuestOrders = cache(async (user: Pick<User, "id" | "email" | "email_confirmed_at">) => {
  if (!user.email || !user.email_confirmed_at) return;
  const now = new Date().toISOString();
  const { error } = await serviceClient()
    .from("orders")
    .update({ user_id: user.id, customer_seen_at: now })
    .is("user_id", null)
    .eq("email", user.email.toLowerCase());
  if (error) console.error("[customer] claim orders failed", error.message);
});

/** Absolute origin of this request (works on localhost, previews and production). */
export async function requestOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/** How the user signs in: Google-only accounts have no password to change. */
export const hasPassword = (user: User) => (user.identities ?? []).some((i) => i.provider === "email") || user.app_metadata?.provider === "email";

export const displayName = (user: User, profileName?: string | null) =>
  profileName || (user.user_metadata?.full_name as string | undefined) || (user.user_metadata?.name as string | undefined) || user.email?.split("@")[0] || "there";

/** Is Google sign-in switched on in Supabase? (Public auth settings, cached 5 minutes.) Hides the button until it is. */
export async function googleEnabled(): Promise<boolean> {
  if (!hasSupabase()) return false;
  try {
    const res = await fetch(`${supabaseUrl()}/auth/v1/settings`, { headers: { apikey: supabaseAnonKey() }, next: { revalidate: 300 } });
    if (!res.ok) return false;
    const body = (await res.json()) as { external?: Record<string, boolean> };
    return body.external?.google === true;
  } catch {
    return false;
  }
}
