import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/account/auth-card";
import { GoogleButton, OrDivider } from "@/components/account/auth-bits";
import { getCustomer, googleEnabled } from "@/lib/customer/auth";
import { safeNext } from "@/lib/customer/journey";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create an account", robots: { index: false } };

export default async function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; email?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const [user, google] = await Promise.all([getCustomer(), googleEnabled()]);
  if (user) redirect(next);
  const qs = next === "/account" ? "" : `?next=${encodeURIComponent(next)}`;
  return (
    <AuthCard
      title="Create your account"
      intro="Free, and takes a few seconds. Orders you've already placed with the same email show up automatically."
      footer={<>Already have an account? <Link href={`/login${qs}`} className="font-semibold text-brand hover:underline">Sign in</Link></>}
    >
      {google && <><GoogleButton next={next} /><OrDivider /></>}
      <SignupForm next={next} email={sp.email?.slice(0, 200) ?? ""} />
    </AuthCard>
  );
}
