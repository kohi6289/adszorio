import type { Metadata } from "next";
import Link from "next/link";
import { Container, PageHeader } from "@/components/shared/section";
import { TrackForm } from "./track-form";

export const metadata: Metadata = { title: "Track your order", robots: { index: false } };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ code?: string }> }) {
  const { code } = await searchParams;
  return (
    <>
      <PageHeader eyebrow="Orders" title="Track your order" intro="Enter your order code and the email you ordered with." />
      <Container className="max-w-[860px] py-10 md:py-14">
        <TrackForm initialCode={code?.toUpperCase().slice(0, 12) ?? ""} />
        <p className="mt-6 text-sm text-fg-muted">
          Tired of codes? <Link href="/login?next=/account" className="font-medium text-brand underline underline-offset-2">Sign in</Link> or{" "}
          <Link href="/signup" className="font-medium text-brand underline underline-offset-2">create a free account</Link> with the same email to see all your orders and live updates in one place.
        </p>
      </Container>
    </>
  );
}
