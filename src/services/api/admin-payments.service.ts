import { api } from "@/lib/api-client";
import type { ApiMeta } from "@/lib/api-client";
import type {
  AdminEarningsTotals,
  AdminPaypalAccount,
  AdminPayment,
  AdminPaymentDetail,
  AdminPaymentQuery,
  AdminRefund,
  AdminRefundQuery,
  AdminRefundRequest,
} from "@/types/payment";

const paged = (meta: ApiMeta | undefined, fallbackPage: number) => ({
  total: Number(meta?.total ?? 0),
  page: Number(meta?.page ?? fallbackPage),
  totalPages: Number(meta?.totalPages ?? 1),
});

/** Raw admin payment, refund and earnings endpoints. Screens use services/admin/payment.service.ts instead. */
export const adminPaymentsService = {
  async list(query: AdminPaymentQuery = {}) {
    const { data, meta } = await api.get<{ payments: AdminPayment[] }>("/admin/payments", { ...query });
    return { payments: data.payments, ...paged(meta, query.page ?? 1) };
  },

  async get(id: number): Promise<AdminPaymentDetail> {
    return (await api.get<AdminPaymentDetail>(`/admin/payments/${id}`)).data;
  },

  /** The amount is optional (omitted = everything still refundable). The reason is required. */
  async refund(paymentId: number, body: AdminRefundRequest, idempotencyKey: string): Promise<{ refund: AdminRefund; replayed: boolean }> {
    return (await api.post<{ refund: AdminRefund; replayed: boolean }>(`/admin/payments/${paymentId}/refunds`, body, { "Idempotency-Key": idempotencyKey })).data;
  },

  async listRefunds(query: AdminRefundQuery = {}) {
    const { data, meta } = await api.get<{ refunds: AdminRefund[] }>("/admin/refunds", { ...query });
    return { refunds: data.refunds, ...paged(meta, query.page ?? 1) };
  },

  async verifyRefund(id: number): Promise<AdminRefund> {
    return (await api.post<{ refund: AdminRefund }>(`/admin/refunds/${id}/verify`)).data.refund;
  },

  /** Null when the partner has not started connecting PayPal. */
  async getSeller(partnerId: number): Promise<AdminPaypalAccount | null> {
    return (await api.get<{ account: AdminPaypalAccount | null }>(`/admin/partners/${partnerId}/paypal`)).data.account;
  },

  async sellerLink(partnerId: number): Promise<string> {
    return (await api.post<{ url: string }>(`/admin/partners/${partnerId}/paypal/onboarding-link`)).data.url;
  },

  /** The server asks PayPal about this merchant and only then records the account. */
  async sellerVerify(partnerId: number, merchantId: string): Promise<AdminPaypalAccount> {
    return (await api.post<{ account: AdminPaypalAccount }>(`/admin/partners/${partnerId}/paypal/verify`, { merchantId })).data.account;
  },

  async earnings(): Promise<AdminEarningsTotals[]> {
    return (await api.get<{ totals: AdminEarningsTotals[] }>("/admin/earnings")).data.totals;
  },
};
