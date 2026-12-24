import "server-only";
import { cache } from "react";
import { serviceClient } from "@/lib/supabase/service";
import type { OrderStatus, PaymentStatus, StatusEvent } from "@/types/models";

// Customer-safe view of orders. Never select risk flags, IP country, admin notes or proof files here.
const COLUMNS =
  "order_code,quantity,target_link,currency,amount,amount_usd,status,payment_status,start_count,delivered_count," +
  "status_history,created_at,customer_updated_at,customer_seen_at,services(name,slug,start_time,refill_days),packages(name,slug)";

export interface MyOrder {
  order_code: string;
  item: string;
  isPackage: boolean;
  quantity: number;
  target_link: string;
  currency: string;
  amount: number;
  amount_usd: number;
  status: OrderStatus;
  payment_status: PaymentStatus;
  start_count: number | null;
  delivered_count: number | null;
  history: StatusEvent[];
  created_at: string;
  customer_updated_at: string;
  customer_seen_at: string | null;
  start_time: string | null;
  refill_days: number;
  serviceSlug: string | null;
}

type Row = Record<string, unknown> & {
  services: { name: string; slug: string; start_time: string; refill_days: number } | null;
  packages: { name: string; slug: string } | null;
};

function shape(r: Row): MyOrder {
  return {
    order_code: r.order_code as string,
    item: r.services ? r.services.name : `${r.packages?.name ?? ""} package`,
    isPackage: !r.services,
    quantity: r.quantity as number,
    target_link: r.target_link as string,
    currency: r.currency as string,
    amount: Number(r.amount),
    amount_usd: Number(r.amount_usd),
    status: r.status as OrderStatus,
    payment_status: r.payment_status as PaymentStatus,
    start_count: r.start_count as number | null,
    delivered_count: r.delivered_count as number | null,
    history: (r.status_history as StatusEvent[]) ?? [],
    created_at: r.created_at as string,
    customer_updated_at: r.customer_updated_at as string,
    customer_seen_at: r.customer_seen_at as string | null,
    start_time: r.services?.start_time ?? null,
    refill_days: r.services?.refill_days ?? 0,
    serviceSlug: r.services?.slug ?? null,
  };
}

export const listMyOrders = cache(async (userId: string): Promise<MyOrder[]> => {
  const { data, error } = await serviceClient().from("orders").select(COLUMNS).eq("user_id", userId).order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return (data as unknown as Row[]).map(shape);
});

export async function getMyOrder(userId: string, code: string): Promise<MyOrder | null> {
  if (!/^ADZ-\d{1,10}$/.test(code)) return null;
  const { data } = await serviceClient().from("orders").select(COLUMNS).eq("user_id", userId).eq("order_code", code).maybeSingle();
  return data ? shape(data as unknown as Row) : null;
}

/** The customer opened the order: clear its "New update" badge. */
export async function markSeen(userId: string, code: string) {
  await serviceClient().from("orders").update({ customer_seen_at: new Date().toISOString() }).eq("user_id", userId).eq("order_code", code);
}
