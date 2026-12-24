import { ArrowRight, PackageOpen } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/account/auto-refresh";
import { Flash, NewBadge, Stepper } from "@/components/account/order-ui";
import { LocalTime } from "@/components/shared/local-time";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { claimGuestOrders, requireCustomer } from "@/lib/customer/auth";
import { hasUpdate, journey, progress } from "@/lib/customer/journey";
import { listMyOrders } from "@/lib/customer/orders";
import { fmtInt, fmtUsd } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My orders" };

const NOTICES: Record<string, string> = {
  "signed-in": "You're signed in.",
  "email-confirmed": "Email confirmed. Your account is ready.",
  "password-set": "Your new password is saved.",
};

export default async function MyOrders({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  const [{ notice }, user] = await Promise.all([searchParams, requireCustomer()]);
  await claimGuestOrders(user); // also catches guest orders placed while signed out
  const orders = await listMyOrders(user.id);
  const active = orders.filter((o) => !["completed", "partial", "cancelled", "refunded"].includes(o.status)).length;

  return (
    <div className="grid gap-5">
      {notice && NOTICES[notice] && <Flash>{NOTICES[notice]}</Flash>}
      {!user.email_confirmed_at && <Flash tone="info">Please confirm your email (check your inbox) so we can link your orders to this account.</Flash>}

      {orders.length === 0 ? (
        <div className="grid justify-items-center rounded-lg border border-dashed border-border-strong bg-surface p-10 text-center">
          <PackageOpen aria-hidden className="size-10 text-fg-subtle" />
          <h2 className="mt-3 font-display text-xl font-semibold">No orders yet</h2>
          <p className="mt-1 max-w-[46ch] text-fg-muted">
            Orders you place while signed in appear here with live status. Ordered before with {user.email}? They&rsquo;ll show up here automatically.
          </p>
          <Button asChild size="lg" className="mt-5"><Link href="/order">Place an order</Link></Button>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-fg-muted">
              {orders.length} order{orders.length === 1 ? "" : "s"}{active ? `, ${active} in progress` : ""}
            </p>
            <AutoRefresh />
          </div>
          <ul className="grid gap-3">
            {orders.map((o) => {
              const j = journey(o.status, o.payment_status);
              const p = progress(o, o.isPackage);
              const fresh = hasUpdate(o);
              return (
                <li key={o.order_code}>
                  <Link
                    href={`/account/orders/${o.order_code}`}
                    className={cn(
                      "group block rounded-lg border bg-surface p-4 transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-2 md:p-5",
                      fresh ? "border-brand/50 ring-1 ring-brand/20" : "border-border",
                    )}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-mono text-sm text-fg-muted">{o.order_code}{fresh && <NewBadge />}</p>
                        <h2 className="mt-0.5 font-display text-lg font-semibold">{o.isPackage ? "" : `${fmtInt(o.quantity)} × `}{o.item}</h2>
                        <p className="text-sm text-fg-muted">Placed <LocalTime iso={o.created_at} /> · {fmtUsd(o.amount_usd)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={o.status} />
                        <ArrowRight aria-hidden className="size-5 text-fg-subtle transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </div>
                    <div className="mt-4"><Stepper j={j} compact /></div>
                    <p className={cn("mt-3 text-sm", j.actionNeeded ? "font-semibold text-warning" : "text-fg-muted")}>
                      {j.headline}{p ? ` · ${fmtInt(p.delivered)} of ${fmtInt(o.quantity)} delivered (${p.percent}%)` : ""}
                      {j.actionNeeded && " · action needed"}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
