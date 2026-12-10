import { describe, expect, it } from "vitest";
import {
  buildMoneyRows, filterPayments, inDateRange, matchesSearch, needsClientFiltering, NO_PAYMENT_FILTERS, parseAmountToCents,
  refundableCents, refundBlock, refundRequest, validateRefund,
} from "@/features/admin/payments";
import type { AdminPayment } from "@/types/payment";

const pay = (o: Partial<AdminPayment> = {}): AdminPayment => ({
  id: 1, reference: "PAY-ABC123", reservationId: 7, bookingReference: "BK-0007", purpose: "full", method: "paypal", status: "successful",
  amount: 150, refundedAmount: 0, currency: "USD", gatewayOrderId: "ORDER9", gatewayCaptureId: "CAP9", createdAt: "2026-12-01T10:00:00.000Z",
  paidAt: "2026-12-01T10:01:00.000Z", customerId: 3, partnerId: 4, customerName: "Ayesha Khan", customerEmail: "ayesha@example.com",
  partnerCompanyName: "Lahore Rentals", reservationStatus: "confirmed", gateway: "paypal", gatewayStatus: "COMPLETED", failureCode: null,
  platformFeeAmount: 15, gatewayEnvironment: "sandbox", sellerMerchantId: "SELLER1", needsReview: false, reviewReason: null, updatedAt: "2026-12-01T10:01:00.000Z",
  ...o,
} as AdminPayment);

describe("amounts", () => {
  it("accepts positive amounts with at most 2 decimals", () => {
    expect(parseAmountToCents("12.5")).toBe(1250);
    expect(parseAmountToCents(" 0.01 ")).toBe(1);
    expect(parseAmountToCents("100")).toBe(10000);
  });
  it("rejects zero, negatives, 3 decimals, text and empty", () => {
    for (const bad of ["0", "0.00", "-5", "1.234", "abc", "", "1e3", "1,5"]) expect(parseAmountToCents(bad)).toBeNull();
  });
});

describe("refundable amount", () => {
  it("is the captured amount minus what is refunded, in cents (no float drift)", () => {
    expect(refundableCents(pay({ amount: 0.3, refundedAmount: 0.1 }))).toBe(20);
    expect(refundableCents(pay({ amount: 150, refundedAmount: 50.25 }))).toBe(9975);
  });
  it("is zero unless the payment is successful, and never negative", () => {
    expect(refundableCents(pay({ status: "pending" }))).toBe(0);
    expect(refundableCents(pay({ status: "failed" }))).toBe(0);
    expect(refundableCents(pay({ amount: 10, refundedAmount: 12 }))).toBe(0);
  });
});

describe("refund eligibility", () => {
  it("allows a successful, captured, not fully refunded payment", () => expect(refundBlock(pay(), [])).toBeNull());
  it("blocks other states", () => {
    expect(refundBlock(pay({ status: "pending" }), [])).toBe("not_successful");
    expect(refundBlock(pay({ gatewayCaptureId: null }), [])).toBe("no_capture");
    expect(refundBlock(pay({ refundedAmount: 150 }), [])).toBe("fully_refunded");
    expect(refundBlock(pay(), [{ status: "pending" }])).toBe("refund_in_progress");
  });
  it("a failed or finished refund does not block a new one", () => expect(refundBlock(pay(), [{ status: "failed" }, { status: "successful" }])).toBeNull());
});

describe("refund validation", () => {
  const max = 10000;
  it("requires a reason of 3 to 500 characters", () => {
    expect(validateRefund({ mode: "full", amount: "", reason: "" }, max).reason).toBeTruthy();
    expect(validateRefund({ mode: "full", amount: "", reason: "  ab " }, max).reason).toBeTruthy();
    expect(validateRefund({ mode: "full", amount: "", reason: "abc" }, max)).toEqual({});
    expect(validateRefund({ mode: "full", amount: "", reason: "x".repeat(501) }, max).reason).toBeTruthy();
  });
  it("a partial refund needs an amount within what is refundable", () => {
    const d = (amount: string) => validateRefund({ mode: "partial", amount, reason: "Car unavailable" }, max).amount;
    expect(d("")).toBeTruthy();
    expect(d("0")).toBeTruthy();
    expect(d("100.01")).toBeTruthy();
    expect(d("1.999")).toBeTruthy();
    expect(d("100")).toBeUndefined();
    expect(d("0.01")).toBeUndefined();
  });
  it("ignores the amount box for a full refund", () => expect(validateRefund({ mode: "full", amount: "999999", reason: "Duplicate" }, max)).toEqual({}));
  it("builds the request: a full refund sends no amount, a partial one sends the typed amount", () => {
    expect(refundRequest({ mode: "full", amount: "5", reason: " Duplicate " })).toEqual({ reason: "Duplicate" });
    expect(refundRequest({ mode: "partial", amount: "12.50", reason: "Late return" })).toEqual({ amount: 12.5, reason: "Late return" });
  });
});

describe("search and date filters", () => {
  it("searches reference, booking, customer, email, partner and PayPal ids, case-insensitively", () => {
    const p = pay();
    for (const t of ["pay-abc", "BK-0007", "ayesha", "EXAMPLE.COM", "lahore", "order9", "cap9", "#7"]) expect(matchesSearch(p, t)).toBe(true);
    expect(matchesSearch(p, "nobody")).toBe(false);
    expect(matchesSearch(p, "   ")).toBe(true);
  });
  it("date range is inclusive on both ends and open when empty", () => {
    expect(inDateRange("2026-12-01T23:59:59Z", "2026-12-01", "2026-12-01")).toBe(true);
    expect(inDateRange("2026-11-30T23:59:59Z", "2026-12-01", "")).toBe(false);
    expect(inDateRange("2026-12-02T00:00:00Z", "", "2026-12-01")).toBe(false);
    expect(inDateRange("2026-12-02T00:00:00Z", "", "")).toBe(true);
  });
  it("combines search and dates", () => {
    const rows = [pay({ id: 1 }), pay({ id: 2, customerName: "Bilal", createdAt: "2026-12-05T00:00:00Z" })];
    expect(filterPayments(rows, { ...NO_PAYMENT_FILTERS, search: "bilal" }).map((r) => r.id)).toEqual([2]);
    expect(filterPayments(rows, { ...NO_PAYMENT_FILTERS, dateTo: "2026-12-02" }).map((r) => r.id)).toEqual([1]);
  });
  it("only search and dates need client-side filtering", () => {
    expect(needsClientFiltering({ ...NO_PAYMENT_FILTERS, status: "failed", method: "card" })).toBe(false);
    expect(needsClientFiltering({ ...NO_PAYMENT_FILTERS, search: "x" })).toBe(true);
    expect(needsClientFiltering({ ...NO_PAYMENT_FILTERS, dateFrom: "2026-12-01" })).toBe(true);
  });
});

describe("dashboard money", () => {
  it("sums only successful payments per currency and joins the ledger", () => {
    const rows = buildMoneyRows(
      [pay({ amount: 100.1, refundedAmount: 0.1 }), pay({ amount: 200.2, refundedAmount: 50 }), pay({ status: "failed", amount: 999 }), pay({ currency: "EUR", amount: 10 })],
      [{ currency: "USD", gross: 250.2, commission: 25.02, net: 225.18, unpaid: 0, paidOut: 0 }],
    );
    expect(rows).toEqual([
      { currency: "EUR", captured: 10, refunded: 0, commission: 0, partnerEarnings: 0 },
      { currency: "USD", captured: 300.3, refunded: 50.1, commission: 25.02, partnerEarnings: 225.18 },
    ]);
  });
  it("is empty with no data", () => expect(buildMoneyRows([], [])).toEqual([]));
});

import { isMerchantId } from "@/features/admin/payments";
describe("PayPal merchant id", () => {
  it("accepts 8 to 32 capital letters and digits", () => {
    expect(isMerchantId("SELLERTEST001")).toBe(true);
    expect(isMerchantId(" ABCDEFGH ")).toBe(true);
  });
  it("rejects anything else", () => {
    for (const bad of ["", "short", "lower1234567", "HAS SPACE123", "A".repeat(33), "ABC-DEF-GHI"]) expect(isMerchantId(bad)).toBe(false);
  });
});
