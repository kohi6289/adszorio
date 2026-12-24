"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { PasswordInput, SubmitButton } from "@/components/account/auth-bits";
import { describedBy, Field, Input } from "@/components/ui/form";
import type { ActionState } from "@/lib/actions-util";
import { signInWithPassword } from "@/lib/customer/auth-actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState<ActionState, FormData>(signInWithPassword, { status: "idle" });
  const fe = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  // Controlled: React resets uncontrolled fields after every submit, which would wipe the email on a typo.
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <Field id="l-email" label="Email" error={fe.email}>
        <Input id="l-email" name="email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required {...describedBy("l-email", fe.email)} />
      </Field>
      <Field id="l-pass" label={<span className="flex items-center justify-between">Password<Link href="/forgot-password" className="text-sm font-medium text-brand hover:underline">Forgot password?</Link></span>} error={fe.password}>
        <PasswordInput id="l-pass" name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required {...describedBy("l-pass", fe.password)} />
      </Field>
      {state.status === "error" && !Object.keys(fe).length && <p role="alert" className="text-sm font-medium text-danger">{state.message}</p>}
      <SubmitButton pendingText="Signing in…" className="w-full">Sign in</SubmitButton>
    </form>
  );
}
