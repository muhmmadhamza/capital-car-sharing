import { api } from "@/lib/api-client";
import type { ApiMeta } from "@/lib/api-client";
import type { Payment, PaymentDetail, PaymentMethod, PaymentOptions, PaymentOutcome, PaymentPurpose, PaymentStatus, StartedPayment } from "@/types/payment";

export const paymentsService = {
  async getOptions(reservationId: number): Promise<PaymentOptions> {
    const { data } = await api.get<PaymentOptions>(`/customers/me/reservations/${reservationId}/payment-options`);
    return data;
  },

  /** Only the purpose and method are sent; the server decides the amount. */
  async start(reservationId: number, body: { purpose: PaymentPurpose; method: PaymentMethod }, idempotencyKey: string): Promise<StartedPayment> {
    const { data } = await api.post<StartedPayment>(`/customers/me/reservations/${reservationId}/payments`, body, { "Idempotency-Key": idempotencyKey });
    return data;
  },

  async capture(paymentId: number): Promise<PaymentOutcome> {
    return (await api.post<PaymentOutcome>(`/customers/me/payments/${paymentId}/capture`)).data;
  },

  async verify(paymentId: number): Promise<PaymentOutcome> {
    return (await api.post<PaymentOutcome>(`/customers/me/payments/${paymentId}/verify`)).data;
  },

  async cancel(paymentId: number): Promise<PaymentOutcome> {
    return (await api.post<PaymentOutcome>(`/customers/me/payments/${paymentId}/cancel`)).data;
  },

  async list(params: { reservationId?: number; status?: PaymentStatus | "refunded" | "partially_refunded"; page?: number; limit?: number } = {}): Promise<{ payments: Payment[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ payments: Payment[] }>("/customers/me/payments", params);
    return { payments: data.payments, meta };
  },

  async get(paymentId: number): Promise<PaymentDetail> {
    return (await api.get<PaymentDetail>(`/customers/me/payments/${paymentId}`)).data;
  },
};
