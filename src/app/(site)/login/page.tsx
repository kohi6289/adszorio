import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard, LOGIN_ERRORS } from "@/components/account/auth-card";
import { GoogleButton, OrDivider } from "@/components/account/auth-bits";
import { Flash } from "@/components/account/order-ui";
import { getCustomer, googleEnabled } from "@/lib/customer/auth";
import { safeNext } from "@/lib/customer/journey";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const [user, google] = await Promise.all([getCustomer(), googleEnabled()]);
  if (user) redirect(next);
  const qs = next === "/account" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthCard
      title="Sign in"
      intro="See all your orders and their live status in one place."
      footer={<>New here? <Link href={`/signup${qs}`} className="font-semibold text-brand hover:underline">Create an account</Link></>}
    >
      {sp.error && LOGIN_ERRORS[sp.error] && <div className="mb-4"><Flash tone="error">{LOGIN_ERRORS[sp.error]}</Flash></div>}
      {google && <><GoogleButton next={next} /><OrDivider /></>}
      <LoginForm next={next} />
    </AuthCard>
  );
}
