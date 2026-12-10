import { BOOKING_PAYMENT_LABELS, PAYMENT_STATE_LABELS, type PaymentDisplayState } from "@/features/payments/status";
import { cn } from "@/lib/utils";
import type { BookingPaymentStatus } from "@/types/payment";

const green = "border-[#1E6B45]/25 bg-[#E7F4EC] text-[#14543A]";
const gold = "border-gold-700/30 bg-gold-500/15 text-navy-900";
const red = "border-[#B3261E]/25 bg-[#FBEAE9] text-[#8E1D17]";
const navy = "border-navy-700/25 bg-navy-900/[0.06] text-navy-900";
const pill = "inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold leading-snug";

const paymentTones: Record<PaymentDisplayState, string> = {
  pending: gold,
  successful: green,
  failed: red,
  cancelled: navy,
  refunded: navy,
  partially_refunded: navy,
};

const bookingTones: Record<BookingPaymentStatus, string> = {
  unpaid: gold,
  partially_paid: gold,
  paid: green,
  partially_refunded: navy,
  refunded: navy,
};

export function PaymentStateBadge({ state }: { state: PaymentDisplayState }) {
  return <span className={cn(pill, paymentTones[state])}>{PAYMENT_STATE_LABELS[state]}</span>;
}

export function BookingPaymentBadge({ status }: { status: BookingPaymentStatus }) {
  return <span className={cn(pill, bookingTones[status])}>{BOOKING_PAYMENT_LABELS[status]}</span>;
}
