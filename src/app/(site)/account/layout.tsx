import type { Metadata } from "next";
import { Container } from "@/components/shared/section";
import { AccountNav } from "@/components/account/account-nav";
import { displayName, requireCustomer } from "@/lib/customer/auth";
import { signOutCustomer } from "@/lib/customer/auth-actions";
import { hasUpdate } from "@/lib/customer/journey";
import { listMyOrders } from "@/lib/customer/orders";
import { sessionClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: { default: "My account", template: "%s · My account" }, robots: { index: false } };

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireCustomer();
  const [orders, { data: profile }] = await Promise.all([
    listMyOrders(user.id),
    (await sessionClient()).from("customer_profiles").select("full_name").eq("user_id", user.id).maybeSingle(),
  ]);
  const unread = orders.filter(hasUpdate).length;
  return (
    <Container className="py-8 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-fg-muted">Signed in as {user.email}</p>
          <h1 className="font-display text-display-lg font-semibold">Hi, {displayName(user, profile?.full_name).split(" ")[0]}</h1>
        </div>
        <form action={signOutCustomer}>
          <button type="submit" className="inline-flex min-h-11 cursor-pointer items-center rounded-md px-3 text-sm font-medium text-fg-muted hover:bg-surface-2 hover:text-fg">Sign out</button>
        </form>
      </div>
      <AccountNav unread={unread} />
      <div className="mt-6">{children}</div>
    </Container>
  );
}
