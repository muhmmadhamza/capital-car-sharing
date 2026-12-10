import { apiAdminPayments } from "./api-repository";
import type { AdminPaymentRepository } from "./contracts";

const repo: AdminPaymentRepository = apiAdminPayments;

export const listPayments: AdminPaymentRepository["listPayments"] = (query) => repo.listPayments(query);
export const listAllPayments: AdminPaymentRepository["listAllPayments"] = (query) => repo.listAllPayments(query);
export const getPayment: AdminPaymentRepository["getPayment"] = (id) => repo.getPayment(id);
export const getPaymentStats: AdminPaymentRepository["getPaymentStats"] = () => repo.getPaymentStats();
export const refundPayment: AdminPaymentRepository["refundPayment"] = (id, request, key) => repo.refundPayment(id, request, key);
export const listRefunds: AdminPaymentRepository["listRefunds"] = (query) => repo.listRefunds(query);
export const verifyRefund: AdminPaymentRepository["verifyRefund"] = (id) => repo.verifyRefund(id);
export const getPartnerPaypal: AdminPaymentRepository["getPartnerPaypal"] = (id) => repo.getPartnerPaypal(id);
export const createPartnerPaypalLink: AdminPaymentRepository["createPartnerPaypalLink"] = (id) => repo.createPartnerPaypalLink(id);
export const verifyPartnerPaypal: AdminPaymentRepository["verifyPartnerPaypal"] = (id, merchantId) => repo.verifyPartnerPaypal(id, merchantId);
