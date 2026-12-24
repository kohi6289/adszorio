import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, LOGIN_ERRORS } from "@/components/account/auth-card";
import { Flash } from "@/components/account/order-ui";
import { ForgotForm } from "./forgot-form";

export const metadata: Metadata = { title: "Reset your password", robots: { index: false } };

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <AuthCard
      title="Reset your password"
      intro="Enter the email you signed up with and we'll send you a link to choose a new password."
      footer={<Link href="/login" className="font-semibold text-brand hover:underline">← Back to sign in</Link>}
    >
      {error && LOGIN_ERRORS[error] && <div className="mb-4"><Flash tone="error">{LOGIN_ERRORS[error]}</Flash></div>}
      <ForgotForm />
    </AuthCard>
  );
}
