import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/types/models";
import { hasUpdate, journey, progress, safeNext, STAGES } from "./journey";

describe("journey", () => {
  it("covers every status/payment combination with a message", () => {
    for (const s of ORDER_STATUSES) for (const p of PAYMENT_STATUSES) {
      const j = journey(s, p);
      expect(j.headline.length).toBeGreaterThan(3);
      expect(j.detail.length).toBeGreaterThan(10);
      expect(j.stage).toBeGreaterThanOrEqual(0);
      expect(j.stage).toBeLessThanOrEqual(STAGES.length);
    }
  });
  it("asks for payment on a new unpaid order", () => {
    expect(journey("pending", "unpaid")).toMatchObject({ stage: 1, actionNeeded: true, tone: "waiting" });
  });
  it("tells the customer nothing is needed while payment is checked", () => {
    expect(journey("pending", "pending")).toMatchObject({ stage: 1, actionNeeded: false });
  });
  it("moves to in progress once paid or confirmed", () => {
    expect(journey("pending", "paid").stage).toBe(2);
    expect(journey("confirmed", "unpaid").stage).toBe(2);
    expect(journey("in_progress", "paid")).toMatchObject({ stage: 2, tone: "active" });
  });
  it("marks completed as all done and cancelled as stopped", () => {
    expect(journey("completed", "paid").stage).toBe(STAGES.length);
    expect(journey("cancelled", "unpaid").stopped).toBe(true);
    expect(journey("refunded", "refunded").stopped).toBe(true);
  });
});

describe("progress", () => {
  it("is null until counts exist, and for packages", () => {
    expect(progress({ start_count: null, delivered_count: null, quantity: 100 }, false)).toBeNull();
    expect(progress({ start_count: 10, delivered_count: 60, quantity: 1 }, true)).toBeNull();
  });
  it("computes delivered and caps at 100%", () => {
    expect(progress({ start_count: 1000, delivered_count: 1500, quantity: 1000 }, false)).toEqual({ delivered: 500, percent: 50 });
    expect(progress({ start_count: 1000, delivered_count: 2500, quantity: 1000 }, false)).toEqual({ delivered: 1500, percent: 100 });
    expect(progress({ start_count: 1000, delivered_count: 900, quantity: 1000 }, false)).toEqual({ delivered: 0, percent: 0 });
  });
});

describe("hasUpdate", () => {
  it("flags changes after the last visit only", () => {
    expect(hasUpdate({ customer_updated_at: "2026-12-20T10:00:00Z", customer_seen_at: null })).toBe(true);
    expect(hasUpdate({ customer_updated_at: "2026-12-20T10:00:00Z", customer_seen_at: "2026-12-20T09:00:00Z" })).toBe(true);
    expect(hasUpdate({ customer_updated_at: "2026-12-20T10:00:00Z", customer_seen_at: "2026-12-20T10:00:00Z" })).toBe(false);
  });
});

describe("safeNext", () => {
  it("keeps same-site paths", () => {
    expect(safeNext("/account/orders/ADZ-1")).toBe("/account/orders/ADZ-1");
    expect(safeNext("/order?service=x")).toBe("/order?service=x");
  });
  it("rejects anything that could leave the site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "", null, undefined, "javascript:alert(1)"]) {
      expect(safeNext(bad)).toBe("/account");
    }
  });
});
