import { siteConfig } from "@/config/site";
import type { BookingPaymentStatus, Payment, PaymentMethod, PaymentPurpose, PaymentStatus } from "@/types/payment";

export type PaymentDisplayState = PaymentStatus | "refunded" | "partially_refunded";

/** A refund is a state of a successful payment, so it wins over "successful". */
export const paymentState = (p: Pick<Payment, "status" | "refundStatus">): PaymentDisplayState =>
  p.status === "successful" && p.refundStatus !== "none" ? p.refundStatus : p.status;

export const PAYMENT_STATE_LABELS: Record<PaymentDisplayState, string> = {
  pending: "Pending",
  successful: "Successful",
  failed: "Failed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  partially_refunded: "Partially refunded",
};

export const BOOKING_PAYMENT_LABELS: Record<BookingPaymentStatus, string> = {
  unpaid: "Unpaid",
  partially_paid: "Partially paid",
  paid: "Paid in full",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
};

export const PURPOSE_LABELS: Record<PaymentPurpose, string> = {
  deposit: "Advance payment",
  full: "Full payment",
  balance: "Remaining balance",
};

export const METHOD_LABELS: Record<PaymentMethod, string> = {
  paypal: "PayPal",
  card: "Debit or credit card",
  apple_pay: "Apple Pay",
};

/** Payment amounts always show cents and use the currency the server recorded. */
export const formatAmount = (amount: number, currency?: string) =>
  new Intl.NumberFormat(siteConfig.locale, { style: "currency", currency: currency || siteConfig.currency }).format(amount);
