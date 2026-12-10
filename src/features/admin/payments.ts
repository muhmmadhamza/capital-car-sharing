import type { AdminMoneyRow, AdminEarningsTotals, AdminPayment, AdminRefund, PaymentMethod, PaymentStatus } from "@/types/payment";
import { METHOD_LABELS, PAYMENT_STATE_LABELS, type PaymentDisplayState, paymentState } from "@/features/payments/status";
import type { FilterOption } from "@/components/admin/controls";

// ------------------------------------------------------------------------------------------------ money (whole cents)

export const toCents = (amount: number) => Math.round(amount * 100);
export const fromCents = (cents: number) => cents / 100;

/** Parses what a person typed into an amount in cents. Null unless it is a positive number with at most 2 decimals. */
export function parseAmountToCents(text: string): number | null {
  const t = text.trim();
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(t)) return null;
  const cents = Math.round(Number(t) * 100);
  return cents > 0 ? cents : null;
}

// ------------------------------------------------------------------------------------------------ filters

export type AdminPaymentStateFilter = PaymentStatus | "refunded" | "partially_refunded";
export const PAYMENT_STATE_FILTERS: AdminPaymentStateFilter[] = ["successful", "pending", "failed", "cancelled", "partially_refunded", "refunded"];
export const PAYMENT_STATE_OPTIONS: FilterOption[] = PAYMENT_STATE_FILTERS.map((s) => ({ value: s, label: PAYMENT_STATE_LABELS[s as PaymentDisplayState] }));
export const isPaymentStateFilter = (v: string | null): v is AdminPaymentStateFilter => PAYMENT_STATE_FILTERS.some((s) => s === v);

export const PAYMENT_METHODS: PaymentMethod[] = ["paypal", "card", "apple_pay"];
export const PAYMENT_METHOD_OPTIONS: FilterOption[] = PAYMENT_METHODS.map((m) => ({ value: m, label: METHOD_LABELS[m] }));
export const isPaymentMethod = (v: string | null): v is PaymentMethod => PAYMENT_METHODS.some((m) => m === v);

export interface PaymentFilters {
  search: string;
  status: AdminPaymentStateFilter | "all";
  method: PaymentMethod | "all";
  /** yyyy-mm-dd, inclusive, compared with the day the payment was started (UTC, the way times are shown). */
  dateFrom: string;
  dateTo: string;
}

export const NO_PAYMENT_FILTERS: PaymentFilters = { search: "", status: "all", method: "all", dateFrom: "", dateTo: "" };

export const paymentFiltersActive = (f: PaymentFilters) => f.search.trim() !== "" || f.status !== "all" || f.method !== "all" || f.dateFrom !== "" || f.dateTo !== "";

/** Status and method are sent to the server. Free-text search and the date range are applied here, over loaded rows. */
export const needsClientFiltering = (f: PaymentFilters) => f.search.trim() !== "" || f.dateFrom !== "" || f.dateTo !== "";

export function matchesSearch(p: AdminPayment, term: string): boolean {
  const t = term.trim().toLowerCase().replace(/^#/, "");
  if (!t) return true;
  return [p.reference, p.bookingReference, String(p.id), String(p.reservationId), p.customerName, p.customerEmail, p.partnerCompanyName, p.gatewayOrderId, p.gatewayCaptureId]
    .some((v) => (v ?? "").toLowerCase().includes(t));
}

export function inDateRange(createdAt: string, from: string, to: string): boolean {
  const day = createdAt.slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export const filterPayments = (rows: AdminPayment[], f: PaymentFilters) => rows.filter((p) => matchesSearch(p, f.search) && inDateRange(p.createdAt, f.dateFrom, f.dateTo));

// ------------------------------------------------------------------------------------------------ refunds

/** What can still be refunded on a payment, in cents. Never negative. */
export const refundableCents = (p: Pick<AdminPayment, "amount" | "refundedAmount" | "status">) =>
  p.status === "successful" ? Math.max(toCents(p.amount) - toCents(p.refundedAmount), 0) : 0;

export const hasOpenRefund = (refunds: Pick<AdminRefund, "status">[]) => refunds.some((r) => r.status === "pending");

export type RefundBlock = "not_successful" | "no_capture" | "fully_refunded" | "refund_in_progress";

/** Why a refund cannot be started now, or null when it can. The server makes the same checks again. */
export function refundBlock(p: Pick<AdminPayment, "amount" | "refundedAmount" | "status" | "gatewayCaptureId">, refunds: Pick<AdminRefund, "status">[]): RefundBlock | null {
  if (p.status !== "successful") return "not_successful";
  if (!p.gatewayCaptureId) return "no_capture";
  if (refundableCents(p) <= 0) return "fully_refunded";
  if (hasOpenRefund(refunds)) return "refund_in_progress";
  return null;
}

export const REFUND_BLOCK_TEXT: Record<RefundBlock, string> = {
  not_successful: "Only a successful payment can be refunded.",
  no_capture: "PayPal holds no capture for this payment, so there is nothing to refund.",
  fully_refunded: "This payment has already been refunded in full.",
  refund_in_progress: "A refund is already in progress for this payment. Check it with PayPal first.",
};

export const REASON_MIN = 3;
export const REASON_MAX = 500;

export interface RefundDraft {
  mode: "full" | "partial";
  amount: string;
  reason: string;
}

export interface RefundErrors {
  amount?: string;
  reason?: string;
}

/** The same limits the API enforces: amount above zero, 2 decimals, not above what is refundable; reason 3 to 500 characters. */
export function validateRefund(draft: RefundDraft, refundable: number): RefundErrors {
  const errors: RefundErrors = {};
  if (draft.mode === "partial") {
    const cents = parseAmountToCents(draft.amount);
    if (draft.amount.trim() === "") errors.amount = "Enter the amount to refund.";
    else if (cents === null) errors.amount = "Enter an amount above zero with at most 2 decimals.";
    else if (cents > refundable) errors.amount = `The most that can be refunded is ${fromCents(refundable).toFixed(2)}.`;
  }
  const reason = draft.reason.trim();
  if (reason.length < REASON_MIN) errors.reason = `Give a reason of at least ${REASON_MIN} characters.`;
  else if (reason.length > REASON_MAX) errors.reason = `The reason can be at most ${REASON_MAX} characters.`;
  return errors;
}

/** The request body. A full refund sends no amount, so the server refunds exactly what is left. */
export function refundRequest(draft: RefundDraft): { amount?: number; reason: string } {
  const reason = draft.reason.trim();
  if (draft.mode === "full") return { reason };
  const cents = parseAmountToCents(draft.amount);
  return cents === null ? { reason } : { amount: fromCents(cents), reason };
}

export const refundSourceLabel = (s: AdminRefund["source"]) => (s === "admin" ? "Started by an admin" : "Made directly in PayPal");

export const REFUND_STATUS_LABELS: Record<AdminRefund["status"], string> = { pending: "Pending", successful: "Refunded", failed: "Failed" };

// ------------------------------------------------------------------------------------------------ dashboard money

/** Totals per currency from successful payments, joined with the earnings ledger. All sums in whole cents. */
export function buildMoneyRows(successful: Pick<AdminPayment, "amount" | "refundedAmount" | "currency" | "status">[], earnings: AdminEarningsTotals[]): AdminMoneyRow[] {
  const rows = new Map<string, { captured: number; refunded: number; commission: number; partner: number }>();
  const row = (currency: string) => {
    let r = rows.get(currency);
    if (!r) rows.set(currency, (r = { captured: 0, refunded: 0, commission: 0, partner: 0 }));
    return r;
  };
  for (const p of successful) {
    if (p.status !== "successful") continue;
    const r = row(p.currency);
    r.captured += toCents(p.amount);
    r.refunded += toCents(p.refundedAmount);
  }
  for (const e of earnings) {
    const r = row(e.currency);
    r.commission += toCents(e.commission);
    r.partner += toCents(e.net);
  }
  return [...rows.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, r]) => ({ currency, captured: fromCents(r.captured), refunded: fromCents(r.refunded), commission: fromCents(r.commission), partnerEarnings: fromCents(r.partner) }));
}

// ------------------------------------------------------------------------------------------------ PayPal seller account

/** PayPal merchant IDs are 8 to 32 capital letters and digits; the API checks the same. */
export const isMerchantId = (v: string) => /^[A-Z0-9]{8,32}$/.test(v.trim());

export { paymentState };
