"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSiteSettings } from "@/lib/data";
import { emailEnabled, sendEmail, siteUrl } from "@/lib/email";
import { fmtInt, fmtUsd, label } from "@/lib/format";
import { round2, serviceTotalUsd } from "@/lib/pricing";
import { ORDER_STATUSES, PAYMENT_STATUSES, type OrderStatus, type StatusEvent } from "@/types/models";
import { audit, requireAdmin } from "./auth";

const back = (id: string, msg: string) => redirect(`/admin/orders/${id}?saved=${encodeURIComponent(msg)}`);

type Contact = { email: string; customer_name: string; order_code: string; user_id?: string | null };

/** Where the customer follows the order: My orders if it's linked to an account, else the tracking page. */
const followUrl = (o: Contact) => siteUrl(o.user_id ? `/account/orders/${o.order_code}` : `/track?code=${o.order_code}`);

async function emailCustomer(order: Contact, subject: string, body: string) {
  const s = await getSiteSettings();
  await sendEmail({
    to: order.email,
    replyTo: s.contact.email,
    subject: `Order ${order.order_code}: ${subject}`,
    text: `Hi ${order.customer_name},\n\n${body}\n\nSee your order: ${followUrl(order)}\n\n— ${s.brand}`,
  });
}

/** Stamp for any change the customer can see: lights up "New update" in their account. */
const touched = () => ({ customer_updated_at: new Date().toISOString() });

const PAYMENT_NOTE: Partial<Record<string, string>> = {
  pending: "We're checking your payment",
  paid: "Payment received",
  failed: "Payment couldn't be confirmed",
  refunded: "Payment refunded",
};

export async function setOrderStatus(id: string, fd: FormData) {
  const { db, user } = await requireAdmin();
  const status = String(fd.get("status")) as OrderStatus;
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  const notify = emailEnabled() && fd.get("notify") === "on";
  if (!ORDER_STATUSES.includes(status)) back(id, "Invalid status");

  const { data: o } = await db.from("orders").select("status,status_history,requires_review,email,customer_name,order_code,user_id").eq("id", id).single();
  if (!o) back(id, "Order not found");
  // Flagged orders must be approved before they can move forward.
  if (o!.requires_review && !["pending", "cancelled", "refunded"].includes(status)) {
    redirect(`/admin/orders/${id}?error=${encodeURIComponent("This order is flagged. Approve it first, or cancel it.")}`);
  }
  const history = [...((o!.status_history as StatusEvent[]) ?? []), { status, at: new Date().toISOString(), ...(note ? { note } : {}) }];
  await db.from("orders").update({ status, status_history: history, ...touched() }).eq("id", id);
  await audit(db, user.id, "order.status", "orders", id, { from: o!.status, to: status, note });
  if (notify) await emailCustomer(o!, label(status), `Your order ${o!.order_code} is now: ${label(status)}.${note ? `\n\n${note}` : ""}`);
  revalidatePath("/admin", "layout");
  back(id, `Status set to ${label(status)}${notify ? " · customer emailed" : ""}`);
}

export async function setPayment(id: string, fd: FormData) {
  const { db, user } = await requireAdmin();
  const payment_status = String(fd.get("payment_status"));
  const payment_method = String(fd.get("payment_method") ?? "").trim().slice(0, 80) || null;
  const payment_ref = String(fd.get("payment_ref") ?? "").trim().slice(0, 200) || null;
  if (!(PAYMENT_STATUSES as string[]).includes(payment_status)) back(id, "Invalid payment status");
  const { data: o } = await db.from("orders").select("status,status_history,payment_status").eq("id", id).single();
  const update: Record<string, unknown> = { payment_status, payment_method, payment_ref };
  // A payment status change is news for the customer: add it to their timeline.
  if (o && o.payment_status !== payment_status) {
    const note = PAYMENT_NOTE[payment_status] ?? `Payment: ${label(payment_status)}`;
    Object.assign(update, { status_history: [...((o.status_history as StatusEvent[]) ?? []), { status: o.status, at: new Date().toISOString(), note }], ...touched() });
  }
  await db.from("orders").update(update).eq("id", id);
  await audit(db, user.id, "order.payment", "orders", id, { payment_status, payment_method, payment_ref });
  revalidatePath("/admin", "layout");
  back(id, "Payment updated");
}

export async function setFulfilment(id: string, fd: FormData) {
  const { db, user } = await requireAdmin();
  const n = (k: string) => { const v = String(fd.get(k) ?? "").trim(); return v === "" ? null : Math.max(0, Math.floor(Number(v))); };
  const update: Record<string, unknown> = { start_count: n("start_count"), delivered_count: n("delivered_count"), admin_notes: String(fd.get("admin_notes") ?? "").slice(0, 5000) || null };
  // New delivery counts move the customer's progress bar. (Internal notes and proofs are not customer-visible.)
  const { data: before } = await db.from("orders").select("start_count,delivered_count").eq("id", id).single();
  if (before && (before.start_count !== update.start_count || before.delivered_count !== update.delivered_count)) Object.assign(update, touched());

  const files = fd.getAll("proof").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length) {
    const { data: o } = await db.from("orders").select("delivery_proof_urls,order_code").eq("id", id).single();
    const paths = [...((o?.delivery_proof_urls as string[]) ?? [])];
    for (const file of files.slice(0, 6)) {
      if (file.size > 5 * 1024 * 1024 || !/^(image\/(png|jpeg|webp)|application\/pdf)$/.test(file.type)) {
        redirect(`/admin/orders/${id}?error=${encodeURIComponent("Proof files must be PNG, JPG, WebP or PDF, up to 5 MB.")}`);
      }
      const path = `${o?.order_code}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "bin"}`;
      const { error } = await db.storage.from("order-proofs").upload(path, file, { contentType: file.type });
      if (error) redirect(`/admin/orders/${id}?error=${encodeURIComponent(`Upload failed: ${error.message}`)}`);
      paths.push(path);
    }
    update.delivery_proof_urls = paths;
  }
  await db.from("orders").update(update).eq("id", id);
  await audit(db, user.id, "order.fulfilment", "orders", id, { ...update, proofs_added: files.length });
  revalidatePath("/admin", "layout");
  back(id, "Fulfilment details saved");
}

export async function approveOrder(id: string) {
  const { db, user } = await requireAdmin();
  await db.from("orders").update({ requires_review: false }).eq("id", id);
  await audit(db, user.id, "order.approve", "orders", id);
  revalidatePath("/admin", "layout");
  back(id, "Order approved");
}

export async function bulkSetStatus(fd: FormData) {
  const { db, user } = await requireAdmin();
  const ids = fd.getAll("ids").map(String).slice(0, 200);
  const status = String(fd.get("bulk_status")) as OrderStatus;
  const qs = String(fd.get("return") ?? "");
  if (!ids.length || !ORDER_STATUSES.includes(status)) redirect(`/admin/orders?${qs}&error=${encodeURIComponent("Select orders and a status.")}`);
  const { data } = await db.from("orders").select("id,status,status_history,requires_review").in("id", ids);
  let skipped = 0;
  const at = new Date().toISOString();
  for (const o of data ?? []) {
    if (o.requires_review && !["pending", "cancelled", "refunded"].includes(status)) { skipped++; continue; }
    await db.from("orders").update({ status, status_history: [...(o.status_history as StatusEvent[]), { status, at }], customer_updated_at: at }).eq("id", o.id);
  }
  await audit(db, user.id, "order.bulk_status", "orders", null, { ids, status, skipped });
  revalidatePath("/admin", "layout");
  redirect(`/admin/orders?${qs}&saved=${encodeURIComponent(`Updated ${ids.length - skipped} order(s)${skipped ? `, skipped ${skipped} flagged` : ""}`)}`);
}

/**
 * Edit what was ordered: quantity, link(s) and price. The customer sees the change in their account
 * (timeline entry + "New update" badge) and, optionally, by email.
 */
export async function editOrder(id: string, fd: FormData) {
  const { db, user } = await requireAdmin();
  const fail = (msg: string) => redirect(`/admin/orders/${id}?error=${encodeURIComponent(msg)}#edit`);
  const { data: o } = await db
    .from("orders")
    .select("status,status_history,quantity,target_link,amount_usd,fx_rate,email,customer_name,order_code,user_id,service_id,services(price_per_1000_usd)")
    .eq("id", id)
    .single();
  if (!o) return back(id, "Order not found");

  const quantity = o.service_id ? Number(String(fd.get("quantity") ?? "").replace(/[,\s]/g, "")) : o.quantity;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100_000_000) return fail("Quantity must be a whole number above 0.");

  const target_link = String(fd.get("target_link") ?? "").trim().replace(/\r\n/g, "\n");
  if (!target_link || target_link.length > 2000) return fail("Enter the link(s), up to 2,000 characters.");
  if (target_link.split("\n").some((l) => l.trim() && !/https?:\/\/\S+/.test(l))) return fail("Each line of the link field must contain a full link (https://…).");

  let amount_usd = Number(o.amount_usd);
  const service = o.services as unknown as { price_per_1000_usd: number } | null;
  if (fd.get("recalc") === "on" && service) amount_usd = serviceTotalUsd(service, quantity);
  else {
    const raw = String(fd.get("amount_usd") ?? "").trim();
    if (raw !== "") amount_usd = round2(Number(raw));
  }
  if (!Number.isFinite(amount_usd) || amount_usd < 0 || amount_usd > 1_000_000) return fail("Price must be a number between 0 and 1,000,000.");

  const changes: string[] = [];
  if (quantity !== o.quantity) changes.push(`quantity ${fmtInt(o.quantity)} → ${fmtInt(quantity)}`);
  if (target_link !== o.target_link) changes.push("link updated");
  if (amount_usd !== Number(o.amount_usd)) changes.push(`price ${fmtUsd(Number(o.amount_usd))} → ${fmtUsd(amount_usd)}`);
  if (!changes.length) return back(id, "Nothing changed");

  const reason = String(fd.get("reason") ?? "").trim().slice(0, 300);
  const note = `Order updated: ${changes.join(", ")}.${reason ? ` ${reason}` : ""}`;
  const at = new Date().toISOString();
  await db.from("orders").update({
    quantity, target_link, amount_usd, amount: round2(amount_usd * Number(o.fx_rate)),
    status_history: [...((o.status_history as StatusEvent[]) ?? []), { status: o.status, at, note }],
    customer_updated_at: at,
  }).eq("id", id);
  await audit(db, user.id, "order.edit", "orders", id, {
    from: { quantity: o.quantity, target_link: o.target_link, amount_usd: Number(o.amount_usd) },
    to: { quantity, target_link, amount_usd },
    reason,
  });
  const notify = emailEnabled() && fd.get("notify") === "on";
  if (notify) await emailCustomer(o, "updated", `We've updated your order ${o.order_code}: ${changes.join(", ")}.${reason ? `\n\n${reason}` : ""}`);
  revalidatePath("/admin", "layout");
  back(id, `Order updated (${changes.join(", ")})${notify ? " · customer emailed" : ""}`);
}
