"use client";

import { MailCheck } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { PasswordInput, SubmitButton } from "@/components/account/auth-bits";
import { describedBy, Field, Honeypot, Input } from "@/components/ui/form";
import type { ActionState } from "@/lib/actions-util";
import { signUp } from "@/lib/customer/auth-actions";

export function SignupForm({ next, email }: { next: string; email: string }) {
  const [state, action] = useActionState<ActionState<{ email: string }>, FormData>(signUp, { status: "idle" });
  const fe = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  // Controlled so a validation error doesn't clear what was typed (React resets uncontrolled fields on submit).
  const [v, setV] = useState({ name: "", email, password: "" });
  const bind = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value })) });

  if (state.status === "success") {
    return (
      <div role="status" className="text-center">
        <MailCheck aria-hidden className="mx-auto size-10 text-success" />
        <h2 className="mt-3 font-display text-xl font-semibold">Check your email</h2>
        <p className="mt-2 text-fg-muted">
          We sent a confirmation link to <span className="font-medium text-fg">{state.data.email}</span>. Open it to finish creating your account.
        </p>
        <p className="mt-3 text-sm text-fg-subtle">Nothing after a few minutes? Check spam, or <Link href="/login" className="font-medium text-brand hover:underline">sign in</Link> if you already confirmed.</p>
      </div>
    );
  }

  return (
    <form action={action} className="relative grid gap-4" noValidate>
      <Honeypot />
      <input type="hidden" name="next" value={next} />
      <Field id="s-name" label="Your name" error={fe.name}>
        <Input id="s-name" name="name" autoComplete="name" {...bind("name")} required {...describedBy("s-name", fe.name)} />
      </Field>
      <Field id="s-email" label="Email" error={fe.email}>
        <Input id="s-email" name="email" type="email" autoComplete="email" inputMode="email" {...bind("email")} required {...describedBy("s-email", fe.email)} />
      </Field>
      <Field id="s-pass" label="Password" hint="At least 8 characters." error={fe.password}>
        <PasswordInput id="s-pass" name="password" autoComplete="new-password" {...bind("password")} required minLength={8} {...describedBy("s-pass", fe.password)} />
      </Field>
      {state.status === "error" && !Object.keys(fe).length && <p role="alert" className="text-sm font-medium text-danger">{state.message}</p>}
      <SubmitButton pendingText="Creating account…" className="w-full">Create account</SubmitButton>
      <p className="text-center text-xs text-fg-subtle">
        By creating an account you agree to our <Link href="/legal/terms" className="underline underline-offset-2">Terms</Link> and <Link href="/legal/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
      </p>
    </form>
  );
}
