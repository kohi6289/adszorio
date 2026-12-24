"use client";

import { MailCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/account/auth-bits";
import { describedBy, Field, Input } from "@/components/ui/form";
import type { ActionState } from "@/lib/actions-util";
import { forgotPassword } from "@/lib/customer/auth-actions";

export function ForgotForm() {
  const [state, action] = useActionState<ActionState<{ email: string }>, FormData>(forgotPassword, { status: "idle" });
  const fe = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const [email, setEmail] = useState("");
  if (state.status === "success") {
    return (
      <div role="status" className="text-center">
        <MailCheck aria-hidden className="mx-auto size-10 text-success" />
        <h2 className="mt-3 font-display text-xl font-semibold">Check your email</h2>
        <p className="mt-2 text-fg-muted">If <span className="font-medium text-fg">{state.data.email}</span> has an account, a reset link is on its way. It works for one hour.</p>
        <p className="mt-3 text-sm text-fg-subtle">Signed up with Google? You don&rsquo;t need a password: just use Continue with Google.</p>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4" noValidate>
      <Field id="f-email" label="Email" error={fe.email}>
        <Input id="f-email" name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required {...describedBy("f-email", fe.email)} />
      </Field>
      {state.status === "error" && !Object.keys(fe).length && <p role="alert" className="text-sm font-medium text-danger">{state.message}</p>}
      <SubmitButton pendingText="Sending…" className="w-full">Send reset link</SubmitButton>
    </form>
  );
}
