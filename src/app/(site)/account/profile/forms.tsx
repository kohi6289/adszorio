"use client";

import { CheckCircle2 } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { PasswordInput, SubmitButton } from "@/components/account/auth-bits";
import { describedBy, Field, Input, Select } from "@/components/ui/form";
import type { ActionState } from "@/lib/actions-util";
import { saveProfile, updatePassword } from "@/lib/customer/auth-actions";

/** "Saved" confirmation that fades after a few seconds, so every save visibly lands. */
function useSavedFlash(state: ActionState) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (state.status !== "success") return;
    const on = setTimeout(() => setShow(true), 0);
    const off = setTimeout(() => setShow(false), 4000);
    return () => { clearTimeout(on); clearTimeout(off); };
  }, [state]);
  return show;
}

function Saved({ show, text }: { show: boolean; text: string }) {
  return (
    <span role="status" aria-live="polite" className={`inline-flex items-center gap-1.5 text-sm font-medium text-success transition-opacity ${show ? "opacity-100" : "opacity-0"}`}>
      {show && <><CheckCircle2 aria-hidden className="size-4" />{text}</>}
    </span>
  );
}

export function ProfileForm({ countries, initial }: { countries: { code: string; name: string }[]; initial: { name: string; phone: string; country: string } }) {
  const [state, action] = useActionState<ActionState, FormData>(saveProfile, { status: "idle" });
  const fe = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const saved = useSavedFlash(state);
  // Controlled so a validation error keeps what was typed (React resets uncontrolled fields on submit).
  const [v, setV] = useState(initial);
  const bind = (k: keyof typeof v) => ({ value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((s) => ({ ...s, [k]: e.target.value })) });
  return (
    <form action={action} className="mt-4 grid gap-4 sm:grid-cols-2" noValidate>
      <Field id="p-name" label="Name" error={fe.name} className="sm:col-span-2">
        <Input id="p-name" name="name" autoComplete="name" {...bind("name")} {...describedBy("p-name", fe.name)} />
      </Field>
      <Field id="p-country" label="Country" optional error={fe.country}>
        <Select id="p-country" name="country" autoComplete="country" {...bind("country")} {...describedBy("p-country", fe.country)}>
          <option value="">Choose…</option>
          {countries.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
        </Select>
      </Field>
      <Field id="p-phone" label="Phone or WhatsApp" optional error={fe.phone}>
        <Input id="p-phone" name="phone" type="tel" autoComplete="tel" inputMode="tel" {...bind("phone")} placeholder="+1 555 123 4567" {...describedBy("p-phone", fe.phone)} />
      </Field>
      {state.status === "error" && !Object.keys(fe).length && <p role="alert" className="text-sm font-medium text-danger sm:col-span-2">{state.message}</p>}
      <div className="flex items-center gap-4 sm:col-span-2">
        <SubmitButton pendingText="Saving…">Save details</SubmitButton>
        <Saved show={saved} text="Saved" />
      </div>
    </form>
  );
}

export function PasswordForm({ after }: { after?: "reset" }) {
  const [state, action] = useActionState<ActionState, FormData>(updatePassword, { status: "idle" });
  const fe = state.status === "error" ? (state.fieldErrors ?? {}) : {};
  const saved = useSavedFlash(state);
  const [pw, setPw] = useState({ password: "", confirm: "" });
  // Keep typed values after an error; clear them once the new password is saved.
  useEffect(() => {
    if (state.status !== "success") return;
    const t = setTimeout(() => setPw({ password: "", confirm: "" }), 0);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <form action={action} className="mt-3 grid gap-4" noValidate>
      {after && <input type="hidden" name="after" value={after} />}
      <Field id="pw-new" label="New password" hint="At least 8 characters." error={fe.password}>
        <PasswordInput id="pw-new" name="password" autoComplete="new-password" minLength={8} value={pw.password} onChange={(e) => setPw((s) => ({ ...s, password: e.target.value }))} required {...describedBy("pw-new", fe.password)} />
      </Field>
      <Field id="pw-confirm" label="Repeat new password" error={fe.confirm}>
        <PasswordInput id="pw-confirm" name="confirm" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw((s) => ({ ...s, confirm: e.target.value }))} required {...describedBy("pw-confirm", fe.confirm)} />
      </Field>
      {state.status === "error" && !Object.keys(fe).length && <p role="alert" className="text-sm font-medium text-danger">{state.message}</p>}
      <div className="flex items-center gap-4">
        <SubmitButton pendingText="Saving…">{after ? "Save new password" : "Change password"}</SubmitButton>
        <Saved show={saved} text="Password changed" />
      </div>
    </form>
  );
}
