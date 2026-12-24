import { CheckCircle2, CircleSlash, Clock, Hourglass, MessageCircle, Truck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/account/auto-refresh";
import { MarkSeen } from "@/components/account/mark-seen";
import { ProgressBar, Stepper } from "@/components/account/order-ui";
import { Timeline } from "@/components/account/timeline";
import { LocalTime } from "@/components/shared/local-time";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { whatsappLink, whatsappNumber } from "@/lib/contact";
import { requireCustomer } from "@/lib/customer/auth";
import { hasUpdate, journey, progress, type Tone } from "@/lib/customer/journey";
import { getMyOrder } from "@/lib/customer/orders";
import { getSiteSettings } from "@/lib/data";
import { fmtInt, fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: `Order ${(await params).code}` };
}

const TONE: Record<Tone, { box: string; icon: typeof Clock }> = {
  waiting: { box: "border-warning/40 bg-warning/8", icon: Hourglass },
  active: { box: "border-info/40 bg-info/8", icon: Truck },
  done: { box: "border-success/40 bg-success/8", icon: CheckCircle2 },
  stopped: { box: "border-border bg-surface-2", icon: CircleSlash },
};

export default async function OrderPage({ params }: Props) {
  const { code } = await params;
  const user = await requireCustomer(`/account/orders/${code}`);
  const [o, settings] = await Promise.all([getMyOrder(user.id, code.toUpperCase()), getSiteSettings()]);
  if (!o) notFound();

  const j = journey(o.status, o.payment_status);
  const p = progress(o, o.isPackage);
  const tone = TONE[j.tone];
  const Icon = tone.icon;
  const total = `${fmtUsd(o.amount_usd)}${o.currency !== "USD" ? ` (≈ ${o.amount.toFixed(2)} ${o.currency})` : ""}`;
  const wa = whatsappLink(
    whatsappNumber(settings.contact),
    j.actionNeeded
      ? `Hi ${settings.brand}, I placed order ${o.order_code} (${o.isPackage ? "" : `${fmtInt(o.quantity)} × `}${o.item}, ${total}). Please send me the payment details.`
      : `Hi ${settings.brand}, a question about my order ${o.order_code}.`,
  );

  return (
    <div className="grid gap-5">
      <MarkSeen code={o.order_code} active={hasUpdate(o)} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/account" className="inline-flex min-h-9 items-center text-sm text-fg-muted hover:text-fg">← All orders</Link>
        <AutoRefresh />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm text-fg-muted">{o.order_code}</p>
          <h2 className="font-display text-2xl font-semibold">{o.isPackage ? "" : `${fmtInt(o.quantity)} × `}{o.item}</h2>
        </div>
        <div className="flex flex-wrap gap-2"><StatusBadge status={o.status} /><StatusBadge status={o.payment_status} /></div>
      </div>

      <section aria-labelledby="now" className={cn("rounded-lg border p-5", tone.box)}>
        <p className="text-xs font-semibold tracking-wide text-fg-muted uppercase">What&rsquo;s happening now</p>
        <h3 id="now" className="mt-1 flex items-center gap-2 font-display text-xl font-semibold"><Icon aria-hidden className="size-5 shrink-0" />{j.headline}</h3>
        <p className="mt-1 text-fg-muted">{j.detail}</p>
        {j.stage === 2 && !p && o.start_time && <p className="mt-1 text-sm text-fg-muted">Usual start time for this service: {o.start_time}.</p>}
        {(o.status === "completed" || o.status === "partial") && o.refill_days > 0 && <p className="mt-1 text-sm text-fg-muted">Refill guarantee: {o.refill_days} days from delivery.</p>}
        <div className="mt-4 flex flex-wrap gap-3">
          <Button asChild size={j.actionNeeded ? "lg" : "md"} variant={j.actionNeeded ? "primary" : "secondary"}>
            <a href={wa} target="_blank" rel="noopener noreferrer"><MessageCircle aria-hidden />{j.actionNeeded ? "Get payment details on WhatsApp" : "Message us about this order"}</a>
          </Button>
        </div>
      </section>

      <section className="rounded-lg border border-border bg-surface p-5">
        <Stepper j={j} />
        {p && <div className="mt-6"><ProgressBar delivered={p.delivered} total={o.quantity} percent={p.percent} /></div>}
      </section>

      <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
        <section className="rounded-lg border border-border bg-surface">
          <h3 className="border-b border-border px-5 py-3 text-sm font-semibold">Order details</h3>
          <dl className="divide-y divide-border text-sm">
            <Row label="Item">{o.isPackage ? "" : `${fmtInt(o.quantity)} × `}{o.item}</Row>
            <Row label="Link"><span className="break-all whitespace-pre-line">{o.target_link}</span></Row>
            <Row label="Total"><span className="font-mono font-semibold">{fmtUsd(o.amount_usd)}</span>{o.currency !== "USD" && <span className="block text-xs text-fg-muted">≈ {o.amount.toFixed(2)} {o.currency}</span>}</Row>
            <Row label="Payment"><StatusBadge status={o.payment_status} /></Row>
            <Row label="Placed"><LocalTime iso={o.created_at} /></Row>
            <Row label="Last update"><LocalTime iso={o.customer_updated_at} /></Row>
          </dl>
        </section>
        <section className="rounded-lg border border-border bg-surface p-5">
          <h3 className="text-sm font-semibold">Timeline <span className="font-normal text-fg-subtle">(your local time)</span></h3>
          <div className="mt-4"><Timeline history={o.history} seenAt={o.customer_seen_at} /></div>
        </section>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 px-5 py-3">
      <dt className="shrink-0 text-fg-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium">{children}</dd>
    </div>
  );
}
