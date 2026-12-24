import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Container } from "@/components/shared/section";
import { getCustomer } from "@/lib/customer/auth";
import { sessionClient } from "@/lib/supabase/server";
import { countryOptions, COUNTRY_CODES } from "@/lib/countries";
import { getCatalog } from "@/lib/data";
import { OrderWizard } from "./order-wizard";

export const metadata: Metadata = { title: "Place an order", robots: { index: false } };

type Props = { searchParams: Promise<{ service?: string; package?: string; qty?: string }> };

export default async function OrderPage({ searchParams }: Props) {
  const [sp, catalog, h, user] = await Promise.all([searchParams, getCatalog(), headers(), getCustomer()]);
  const profile = user
    ? (await (await sessionClient()).from("customer_profiles").select("full_name,phone,country").eq("user_id", user.id).maybeSingle()).data
    : null;
  const account = user?.email
    ? { email: user.email, name: profile?.full_name ?? (user.user_metadata?.full_name as string | undefined) ?? "", phone: profile?.phone ?? "" }
    : undefined;
  const ip = h.get("x-vercel-ip-country") ?? "";
  const pkg = sp.package && catalog.packages.find((p) => p.slug === sp.package);
  const svc = catalog.services.find((s) => s.slug === sp.service) ?? catalog.services.find((s) => s.is_featured) ?? catalog.services[0];
  const qty = Number(sp.qty);
  const initial = pkg
    ? { kind: "package" as const, slug: pkg.slug, qty: 1 }
    : { kind: "service" as const, slug: svc?.slug ?? "", qty: svc ? (Number.isInteger(qty) && qty >= svc.min_qty && qty <= svc.max_qty ? qty : Math.min(svc.max_qty, Math.max(svc.min_qty, 1000))) : 0 };

  return (
    <Container className="py-10 md:py-14">
      <h1 className="font-display text-display-lg font-semibold">Place an order</h1>
      <p className="mt-2 text-fg-muted">
        Four short steps.{" "}
        {account ? (
          <>Signed in as <span className="font-medium text-fg">{account.email}</span>: this order will appear in <Link href="/account" className="font-medium text-brand underline underline-offset-2">My orders</Link>.</>
        ) : (
          <>No account needed, or <Link href={`/login?next=${encodeURIComponent("/order")}`} className="font-medium text-brand underline underline-offset-2">sign in</Link> to follow all your orders in one place.</>
        )}
      </p>
      <div className="mt-8">
        <OrderWizard
          platforms={catalog.platforms}
          services={catalog.services}
          packages={catalog.packages}
          countries={countryOptions()}
          initial={{ ...initial, country: profile?.country && COUNTRY_CODES.has(profile.country) ? profile.country : COUNTRY_CODES.has(ip) ? ip : "" }}
          account={account}
        />
      </div>
    </Container>
  );
}
