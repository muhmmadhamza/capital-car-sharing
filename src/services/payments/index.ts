import { apiPaymentsRepository } from "./api-repository";
import type { PaymentsRepository } from "./repository";

/** The single entry point screens use for payments, backed by the real API. */
export const payments: PaymentsRepository = apiPaymentsRepository;

export type { PaymentFilters, PaymentsRepository } from "./repository";
