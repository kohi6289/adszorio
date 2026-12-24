import type { Metadata } from "next";
import { requireCustomer } from "@/lib/customer/auth";
import { PasswordForm } from "../profile/forms";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from a password-reset email: /auth/callback has already signed the person in. */
export default async function ResetPasswordPage() {
  await requireCustomer("/account/reset-password");
  return (
    <section className="max-w-[480px] rounded-lg border border-border bg-surface p-5 md:p-6">
      <h2 className="font-display text-lg font-semibold">Choose a new password</h2>
      <p className="mt-1 text-sm text-fg-muted">You&rsquo;re signed in from your reset link. Pick a new password to finish.</p>
      <PasswordForm after="reset" />
    </section>
  );
}
