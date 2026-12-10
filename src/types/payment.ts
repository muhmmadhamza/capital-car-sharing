/** What the payment and earnings endpoints send. Every amount is calculated by the server. */

export type PaymentPurpose = "deposit" | "full" | "balance";
export type PaymentMethod = "paypal" | "card" | "apple_pay";
export type PaymentStatus = "pending" | "successful" | "failed" | "cancelled";
export type RefundStatus = "none" | "partially_refunded" | "refunded";
export type BookingPaymentStatus = "unpaid" | "partially_paid" | "paid" | "partially_refunded" | "refunded";

export interface Payment {
  id: number;
  reference: string;
  reservationId: number;
  bookingReference?: string;
  purpose: PaymentPurpose;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  /** Set once PayPal holds a capture; such a payment can no longer be abandoned. */
  gatewayCaptureId: string | null;
  gatewayOrderId: string | null;
  refundedAmount: number;
  refundStatus: RefundStatus;
  paidAt: string | null;
  createdAt: string;
}

export interface BookingPaymentTotals {
  reservationId: number;
  total: number;
  paid: number;
  refunded: number;
  netPaid: number;
  /** What is still to be paid. A refund never re-opens the bill. */
  outstanding: number;
  currency: string;
  paymentStatus: BookingPaymentStatus;
}

export interface PayableOption {
  purpose: PaymentPurpose;
  amount: number;
}

/** Public values for the PayPal browser SDK. The client secret never leaves the server. */
export interface PayPalPublicConfig {
  clientId: string;
  merchantId: string;
  environment: "sandbox" | "live";
}

export interface PaymentOptions extends BookingPaymentTotals {
  available: boolean;
  options: PayableOption[];
  methods: PaymentMethod[];
  paypal: PayPalPublicConfig | null;
}

export interface StartedPayment {
  payment: Payment;
  orderId: string | null;
  approvalUrl: string | null;
  replayed: boolean;
}

/** The server's verdict after capture, verify or cancel. */
export interface PaymentOutcome {
  payment: Payment;
  booking: BookingPaymentTotals;
}

export interface Refund {
  reference: string;
  amount: number;
  currency: string;
  status: "pending" | "successful" | "failed";
  reason: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface PaymentDetail extends PaymentOutcome {
  refunds: Refund[];
}

// ------------------------------------------------------------------------------------------ partner earnings

export interface EarningsTotals {
  currency: string;
  /** Customer payments minus refunds. */
  gross: number;
  commission: number;
  /** The partner's share after commission and refunds. */
  net: number;
  unpaid: number;
  paidOut: number;
  netCompletedBookings: number;
  netOpenBookings: number;
}

export interface BookingEarning {
  reservationId: number;
  bookingReference: string;
  bookingStatus: "pending" | "confirmed" | "completed" | "cancelled" | "rejected";
  pickupDate: string;
  returnDate: string;
  totalPrice: number;
  commissionPercent: number | null;
  carMake: string;
  carModel: string;
  currency: string;
  paid: number;
  refunded: number;
  commission: number;
  partnerEarnings: number;
}

export interface EarningEntry {
  id: number;
  entryType: "payment" | "refund";
  grossAmount: number;
  commissionAmount: number;
  partnerAmount: number;
  createdAt: string;
}

// ------------------------------------------------------------------------------------------ admin payments

/** A payment as the admin sees it: the customer's fields plus who paid, who is paid, and the platform fee. */
export interface AdminPayment extends Payment {
  customerId: number;
  partnerId: number;
  customerName: string;
  customerEmail: string;
  partnerCompanyName: string;
  reservationStatus: "pending" | "confirmed" | "completed" | "cancelled" | "rejected";
  gateway: string;
  gatewayStatus: string | null;
  failureCode: string | null;
  platformFeeAmount: number;
  gatewayEnvironment: "sandbox" | "live";
  sellerMerchantId: string | null;
  /** Set by the server when a dispute or reversal needs a person to look at it. */
  needsReview: boolean;
  reviewReason: string | null;
  updatedAt: string;
}

export interface AdminRefund {
  id: number;
  reference: string;
  paymentId: number;
  paymentReference: string;
  reservationId: number;
  bookingReference: string | null;
  amount: number;
  currency: string;
  platformFeeRefundAmount: number;
  reason: string | null;
  status: "pending" | "successful" | "failed";
  /** "admin" refunds were started here; "external" ones were made directly in PayPal and picked up by webhook. */
  source: "admin" | "external";
  gatewayRefundId: string | null;
  gatewayStatus: string | null;
  failureCode: string | null;
  requestedBy: { id: number; name: string | null } | null;
  completedAt: string | null;
  createdAt: string;
}

export interface AdminLedgerEntry {
  id: number;
  entryType: "payment" | "refund";
  grossAmount: number;
  commissionAmount: number;
  partnerAmount: number;
  payoutStatus: "unpaid" | "paid";
  createdAt: string;
}

export interface AdminWebhookEvent {
  eventId: string;
  eventType: string;
  outcome: string | null;
  receivedAt: string;
}

export interface AdminPaymentDetail {
  payment: AdminPayment;
  booking: BookingPaymentTotals;
  refunds: AdminRefund[];
  earnings: AdminLedgerEntry[];
  webhookEvents: AdminWebhookEvent[];
}

/** Commission and partner earnings after refunds, per currency (GET /admin/earnings). */
export interface AdminEarningsTotals {
  currency: string;
  gross: number;
  commission: number;
  net: number;
  unpaid: number;
  paidOut: number;
}

export interface AdminPaymentQuery {
  status?: PaymentStatus | "refunded" | "partially_refunded";
  method?: PaymentMethod;
  reservationId?: number;
  customerId?: number;
  partnerId?: number;
  needsReview?: boolean;
  reference?: string;
  page?: number;
  limit?: number;
}

export interface AdminPaymentPage {
  payments: AdminPayment[];
  total: number;
  page: number;
  totalPages: number;
}

export interface AdminRefundQuery {
  status?: AdminRefund["status"];
  paymentId?: number;
  reservationId?: number;
  source?: AdminRefund["source"];
  page?: number;
  limit?: number;
}

export interface AdminRefundPage {
  refunds: AdminRefund[];
  total: number;
  page: number;
  totalPages: number;
}

export interface AdminRefundRequest {
  /** Omitted means "everything still refundable". */
  amount?: number;
  reason: string;
}

/** Counts come from the server (one filtered request each), so they cover every payment, not just a page. */
export interface AdminPaymentCounts {
  total: number;
  successful: number;
  failed: number;
  pending: number;
  cancelled: number;
  /** Fully refunded payments. */
  refunded: number;
  partiallyRefunded: number;
}

export interface AdminMoneyRow {
  currency: string;
  /** Sum of successful payments, before refunds. */
  captured: number;
  /** Sum of everything refunded from those payments. */
  refunded: number;
  /** Platform commission after refunds (earnings ledger). */
  commission: number;
  /** Partners' share after commission and refunds (earnings ledger). */
  partnerEarnings: number;
}

export interface AdminPaymentStats {
  counts: AdminPaymentCounts;
  money: AdminMoneyRow[];
  /** True when there were more successful payments than could be summed; the captured and refunded totals are then incomplete. */
  moneyIncomplete: boolean;
}

/** A partner's PayPal seller account as the server recorded it. `ready` means PayPal confirmed it can receive payments through the platform. */
export interface AdminPaypalAccount {
  partnerId: number;
  environment: "sandbox" | "live";
  merchantId: string | null;
  ready: boolean;
  cardEnabled: boolean;
  applePayEnabled: boolean;
  verifiedAt: string | null;
  updatedAt: string;
}
