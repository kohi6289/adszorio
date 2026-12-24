"use server";

import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fieldErrors, str, type ActionState } from "@/lib/actions-util";
import { COUNTRY_CODES } from "@/lib/countries";
import { rateLimit } from "@/lib/rate-limit";
import { hasSupabase } from "@/lib/supabase/env";
import { sessionClient } from "@/lib/supabase/server";
import { claimGuestOrders, requestOrigin, requireCustomer } from "./auth";
import { safeNext } from "./journey";
import { markSeen } from "./orders";

const NOT_CONNECTED = "Accounts aren't switched on yet. You can still order and track with your order code.";
const CHECK = "Please check the highlighted fields.";
const Email = z.email("Please enter a valid email address.").max(200);
const NewPassword = z.string().min(8, "Use at least 8 characters.").max(72, "Use at most 72 characters.");

export async function signInWithPassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!hasSupabase()) return { status: "error", message: NOT_CONNECTED };
  if (!(await rateLimit("customer-login", 10, 15 * 60_000))) return { status: "error", message: "Too many attempts. Please wait 15 minutes and try again." };
  const email = str(fd, "email").toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!Email.safeParse(email).success) return { status: "error", message: CHECK, fieldErrors: { email: "Please enter a valid email address." } };
  if (!password) return { status: "error", message: CHECK, fieldErrors: { password: "Please enter your password." } };

  const db = await sessionClient();
  const { data, error } = await db.auth.signInWithPassword({ email, password });
  if (data.user) await claimGuestOrders(data.user);
  if (error) {
    if (error.code === "email_not_confirmed") {
      return { status: "error", message: "Please confirm your email first. We sent you a link when you signed up (check spam too)." };
    }
    return { status: "error", message: "Email or password is incorrect. If you signed up with Google, use Continue with Google." };
  }
  redirect(safeNext(str(fd, "next")));
}

export async function signUp(_prev: ActionState<{ email: string }>, fd: FormData): Promise<ActionState<{ email: string }>> {
  if (!hasSupabase()) return { status: "error", message: NOT_CONNECTED };
  if (str(fd, "company_website")) return { status: "error", message: "Something went wrong. Please try again." };
  if (!(await rateLimit("customer-signup", 5, 15 * 60_000))) return { status: "error", message: "Too many sign-ups from your connection. Please wait 15 minutes." };
  const parsed = z.object({
    name: z.string().min(2, "Please enter your name.").max(100),
    email: Email,
    password: NewPassword,
  }).safeParse({ name: str(fd, "name"), email: str(fd, "email").toLowerCase(), password: String(fd.get("password") ?? "") });
  if (!parsed.success) return { status: "error", message: CHECK, fieldErrors: fieldErrors(parsed.error) };

  const db = await sessionClient();
  const next = safeNext(str(fd, "next"));
  const { data, error } = await db.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.name },
      emailRedirectTo: `${await requestOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return { status: "error", message: CHECK, fieldErrors: { password: "That password is too easy to guess. Try a longer one." } };
    if (error.code === "signup_disabled") return { status: "error", message: NOT_CONNECTED };
    console.error("[customer] sign-up failed", error.code, error.message);
    return { status: "error", message: "We couldn't create your account just now. Please try again in a minute." };
  }
  // Email confirmation off (local dev): already signed in.
  if (data.session) redirect(next);
  // Supabase answers the same way when the email already has an account, so nobody can probe which emails exist.
  return { status: "success", data: { email: parsed.data.email } };
}

export async function signInWithGoogle(fd: FormData) {
  if (!hasSupabase()) redirect("/login?error=not-connected");
  const next = safeNext(str(fd, "next"));
  const db = await sessionClient();
  const { data, error } = await db.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await requestOrigin()}/auth/callback?next=${encodeURIComponent(next)}`, queryParams: { prompt: "select_account" } },
  });
  if (error || !data.url) {
    console.error("[customer] google sign-in failed", error?.message);
    redirect(`/login?error=google&next=${encodeURIComponent(next)}`);
  }
  redirect(data.url);
}

export async function forgotPassword(_prev: ActionState<{ email: string }>, fd: FormData): Promise<ActionState<{ email: string }>> {
  if (!hasSupabase()) return { status: "error", message: NOT_CONNECTED };
  if (!(await rateLimit("customer-reset", 5, 15 * 60_000))) return { status: "error", message: "Too many requests. Please wait 15 minutes and try again." };
  const email = str(fd, "email").toLowerCase();
  if (!Email.safeParse(email).success) return { status: "error", message: CHECK, fieldErrors: { email: "Please enter a valid email address." } };
  const db = await sessionClient();
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${await requestOrigin()}/auth/callback?next=/account/reset-password` });
  if (error) console.error("[customer] reset email failed", error.code, error.message);
  // Same answer whether or not the email has an account.
  return { status: "success", data: { email } };
}

/** Sets a new password. Used after a reset link (recovery session) and from the profile page. */
export async function updatePassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  if (!(await rateLimit("customer-password", 8, 15 * 60_000))) return { status: "error", message: "Too many attempts. Please wait 15 minutes." };
  await requireCustomer("/account/profile");
  const next = String(fd.get("password") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  const p = NewPassword.safeParse(next);
  if (!p.success) return { status: "error", message: CHECK, fieldErrors: { password: p.error.issues[0].message } };
  if (next !== confirm) return { status: "error", message: CHECK, fieldErrors: { confirm: "The two passwords don't match." } };
  const db = await sessionClient();
  const { error } = await db.auth.updateUser({ password: next });
  if (error) {
    if (error.code === "same_password") return { status: "error", message: CHECK, fieldErrors: { password: "That's your current password. Choose a new one." } };
    if (error.code === "weak_password") return { status: "error", message: CHECK, fieldErrors: { password: "That password is too easy to guess. Try a longer one." } };
    return { status: "error", message: "We couldn't update your password. Please try again." };
  }
  if (fd.get("after") === "reset") redirect("/account?notice=password-set");
  return { status: "success", data: undefined };
}

export async function saveProfile(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireCustomer("/account/profile");
  const name = str(fd, "name");
  const country = str(fd, "country");
  const phoneRaw = str(fd, "phone");
  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 100) errors.name = "Please enter your name.";
  if (country && !COUNTRY_CODES.has(country)) errors.country = "Please choose your country.";
  let phone: string | null = null;
  if (phoneRaw) {
    const parsed = parsePhoneNumberFromString(phoneRaw, (country || undefined) as CountryCode | undefined);
    if (!parsed?.isValid()) errors.phone = "That number doesn't look valid. Include the country code, e.g. +1 555 123 4567.";
    else phone = parsed.number;
  }
  if (Object.keys(errors).length) return { status: "error", message: CHECK, fieldErrors: errors };

  const db = await sessionClient();
  const { error } = await db.from("customer_profiles").upsert({ user_id: user.id, full_name: name, phone, country: country || null });
  if (error) {
    console.error("[customer] save profile failed", error.message);
    return { status: "error", message: "We couldn't save your details. Please try again." };
  }
  revalidatePath("/account", "layout");
  return { status: "success", data: undefined };
}

export async function signOutCustomer() {
  const db = await sessionClient();
  await db.auth.signOut();
  redirect("/?notice=signed-out");
}

/** Called by the order page once it's on screen: clears that order's "New update" badge. */
export async function markOrderSeen(code: string) {
  const user = await requireCustomer();
  await markSeen(user.id, code);
}
