import type { Metadata } from "next";
import { countryOptions } from "@/lib/countries";
import { hasPassword, requireCustomer } from "@/lib/customer/auth";
import { sessionClient } from "@/lib/supabase/server";
import { PasswordForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Profile & security" };

export default async function ProfilePage() {
  const user = await requireCustomer("/account/profile");
  const { data: profile } = await (await sessionClient()).from("customer_profiles").select("full_name,phone,country").eq("user_id", user.id).maybeSingle();
  const google = (user.identities ?? []).some((i) => i.provider === "google");
  return (
    <div className="grid max-w-[640px] gap-6">
      <section className="rounded-lg border border-border bg-surface p-5 md:p-6">
        <h2 className="font-display text-lg font-semibold">Your details</h2>
        <p className="mt-1 text-sm text-fg-muted">We fill these in for you on your next order.</p>
        <ProfileForm
          countries={countryOptions()}
          initial={{ name: profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "", phone: profile?.phone ?? "", country: profile?.country ?? "" }}
        />
      </section>

      <section className="rounded-lg border border-border bg-surface p-5 md:p-6">
        <h2 className="font-display text-lg font-semibold">Sign-in</h2>
        <dl className="mt-3 grid gap-1 text-sm">
          <div className="flex gap-2"><dt className="text-fg-muted">Email:</dt><dd className="font-medium break-all">{user.email}</dd></div>
          <div className="flex gap-2"><dt className="text-fg-muted">Methods:</dt><dd className="font-medium">{[google && "Google", hasPassword(user) && "Email & password"].filter(Boolean).join(", ")}</dd></div>
        </dl>
        {hasPassword(user) ? (
          <>
            <h3 className="mt-5 text-sm font-semibold">Change password</h3>
            <PasswordForm />
          </>
        ) : (
          <p className="mt-3 text-sm text-fg-muted">You sign in with Google, so there&rsquo;s no password to manage here.</p>
        )}
      </section>
    </div>
  );
}
