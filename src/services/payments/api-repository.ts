import { ApiError } from "@/lib/api-client";
import { paymentsService } from "../api/payments.service";
import { ServiceError, toServiceError } from "../errors";
import type { PaymentsRepository } from "./repository";

/**
 * Like `guard`, but keeps the API's own wording for 502 and 503: "the result is not known yet" and "payments are
 * not available" matter to someone who may just have been charged.
 */
async function call<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ApiError && e.status === 502) throw new ServiceError("network", e.message);
    if (e instanceof ApiError && e.status === 503) throw new ServiceError("unavailable", e.message);
    throw toServiceError(e);
  }
}

export const apiPaymentsRepository: PaymentsRepository = {
  getOptions: (reservationId) => call(() => paymentsService.getOptions(reservationId)),
  start: (reservationId, purpose, method, key) => call(() => paymentsService.start(reservationId, { purpose, method }, key)),
  capture: (id) => call(() => paymentsService.capture(id)),
  verify: (id) => call(() => paymentsService.verify(id)),
  cancel: (id) => call(() => paymentsService.cancel(id)),
  list: (filters) => call(() => paymentsService.list(filters)),
  get: (id) => call(() => paymentsService.get(id)),
};
