import type { OrderStatus, PaymentStatus } from "@/types/models";

// What the customer sees about where their order is. Pure functions: shared by server pages and tests.

export const STAGES = ["Order placed", "Payment", "In progress", "Delivered"] as const;

export type Tone = "waiting" | "active" | "done" | "stopped";

export interface Journey {
  /** Index into STAGES of the stage happening now. Earlier stages are done. STAGES.length = all done. */
  stage: number;
  /** True for cancelled/refunded: the stepper is replaced by a stopped notice. */
  stopped: boolean;
  tone: Tone;
  headline: string;
  detail: string;
  /** The customer needs to do something (send the order on WhatsApp to get payment details). */
  actionNeeded: boolean;
}

export function journey(status: OrderStatus, payment: PaymentStatus): Journey {
  switch (status) {
    case "cancelled":
      return { stage: 0, stopped: true, tone: "stopped", headline: "Order cancelled", detail: "This order was cancelled. If you think this is a mistake, message us and quote your order code.", actionNeeded: false };
    case "refunded":
      return { stage: 0, stopped: true, tone: "stopped", headline: "Refunded", detail: "This order was refunded. Refunds can take a few days to show, depending on how you paid.", actionNeeded: false };
    case "completed":
      return { stage: STAGES.length, stopped: false, tone: "done", headline: "Delivered", detail: "Your order is complete. If anything drops within the refill period, message us with your order code.", actionNeeded: false };
    case "partial":
      return { stage: STAGES.length, stopped: false, tone: "done", headline: "Partially delivered", detail: "Part of your order was delivered. We'll contact you about the rest (a refill or a partial refund).", actionNeeded: false };
    case "processing":
    case "in_progress":
      return { stage: 2, stopped: false, tone: "active", headline: "Delivery in progress", detail: "We're delivering your order now. Progress below updates as we go.", actionNeeded: false };
    case "confirmed":
    case "pending":
      if (payment === "paid" || status === "confirmed") {
        return { stage: 2, stopped: false, tone: "active", headline: "Payment received, starting soon", detail: "We'll record your starting count and begin within the service's start time.", actionNeeded: false };
      }
      if (payment === "pending") {
        return { stage: 1, stopped: false, tone: "waiting", headline: "Checking your payment", detail: "We're confirming your payment. This usually happens within support hours, and there's nothing you need to do.", actionNeeded: false };
      }
      if (payment === "failed") {
        return { stage: 1, stopped: false, tone: "waiting", headline: "Payment didn't go through", detail: "We couldn't confirm your payment. Message us on WhatsApp and we'll help you complete it.", actionNeeded: true };
      }
      return { stage: 1, stopped: false, tone: "waiting", headline: "Waiting for your payment", detail: "Send us your order on WhatsApp and we'll reply with payment details. We start as soon as payment is confirmed.", actionNeeded: true };
  }
}

/** Delivered so far, from the counts the team records. Null when not started or not measurable (packages). */
export function progress(o: { start_count: number | null; delivered_count: number | null; quantity: number }, isPackage: boolean) {
  if (isPackage || o.start_count === null || o.delivered_count === null) return null;
  const delivered = Math.max(0, o.delivered_count - o.start_count);
  return { delivered, percent: Math.min(100, Math.round((delivered / Math.max(1, o.quantity)) * 100)) };
}

/** Something the customer can see changed since they last opened the order. */
export const hasUpdate = (o: { customer_updated_at: string; customer_seen_at: string | null }) =>
  !o.customer_seen_at || new Date(o.customer_updated_at).getTime() > new Date(o.customer_seen_at).getTime();

/** Where to send someone after sign-in. Only same-site paths: never "//evil.com" or "https://…". */
export function safeNext(next: string | null | undefined, fallback = "/account"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
