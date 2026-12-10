import type { ApiMeta } from "@/lib/api-client";
import type { Payment, PaymentDetail, PaymentMethod, PaymentOptions, PaymentOutcome, PaymentPurpose, PaymentStatus, StartedPayment } from "@/types/payment";

export interface PaymentFilters {
  reservationId?: number;
  status?: PaymentStatus | "refunded" | "partially_refunded";
  page?: number;
  limit?: number;
}

/**
 * Data-access contract for the signed-in customer's payments.
 *
 * Implemented by ./api-repository.ts:
 *   GET  /customers/me/reservations/:id/payment-options
 *   POST /customers/me/reservations/:id/payments      (header Idempotency-Key)
 *   POST /customers/me/payments/:id/capture | /verify | /cancel
 *   GET  /customers/me/payments            GET /customers/me/payments/:id
 *
 * A payment counts as successful only when one of these answers says so.
 */
export interface PaymentsRepository {
  getOptions(reservationId: number): Promise<PaymentOptions>;
  start(reservationId: number, purpose: PaymentPurpose, method: PaymentMethod, idempotencyKey: string): Promise<StartedPayment>;
  capture(paymentId: number): Promise<PaymentOutcome>;
  verify(paymentId: number): Promise<PaymentOutcome>;
  cancel(paymentId: number): Promise<PaymentOutcome>;
  list(filters?: PaymentFilters): Promise<{ payments: Payment[]; meta?: ApiMeta }>;
  get(paymentId: number): Promise<PaymentDetail>;
}
