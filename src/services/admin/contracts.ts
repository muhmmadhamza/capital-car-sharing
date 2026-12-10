import type {
  AdminPayment,
  AdminPaypalAccount,
  AdminPaymentDetail,
  AdminPaymentPage,
  AdminPaymentQuery,
  AdminPaymentStats,
  AdminRefund,
  AdminRefundPage,
  AdminRefundQuery,
  AdminRefundRequest,
} from "@/types/payment";
import type { ReservationStatus } from "@/types/reservation";
import type {
  Admin,
  AdminCarDetail,
  AdminCarUpdate,
  AdminCarView,
  AdminCustomerBookingPage,
  AdminCustomerBookingQuery,
  AdminCustomerDetail,
  AdminCustomerPage,
  AdminCustomerQuery,
  AdminDashboard,
  AdminLocation,
  AdminLoginInput,
  AdminPartnerDetail,
  AdminPartnerRow,
  AdminReservationDetail,
  AdminReservationPage,
  AdminReservationQuery,
  AdminReservationStats,
  AdminPasswordChange,
  AdminProfile,
  AdminProfileUpdate,
  AdminSettingsPatch,
  AdminSettingsState,
  CarApprovalStatus,
  CustomerAction,
  PartnerStatus,
} from "@/types/admin";

/**
 * Data-access contracts for the ADMIN area. Screens only import the functions
 * from src/services/admin/*.service.ts, which use ./api-repository.ts. That file
 * adapts the endpoints in src/services/api/admin.service.ts to these shapes.
 *
 * Admin accounts use the same /auth endpoints as everyone else; the repository
 * refuses any session whose role is not "admin". The API must also reject a
 * customer or partner token on every /admin route.
 *
 * Endpoints used:
 *   POST /auth/login, GET /auth/me, POST /auth/logout
 *   GET  /admin/customers, /admin/partners, /admin/cars, /admin/reservations   (paged, all pages are read)
 *   PATCH /admin/cars/:id/approve | reject | suspend
 *   PATCH /admin/partners/:id/activate | suspend
 *   GET  /admin/customers/:id, /admin/customers/:id/reservations
 *   PATCH /admin/customers/:id/suspend | activate | reactivate
 *   GET | PATCH /admin/settings, POST | DELETE /admin/settings/logo
 *   GET | PATCH /admin/settings/profile, PUT /admin/settings/password
 * The customer screens search, filter and page on the server. Other detail pages, counts and the
 * dashboard are built from the full lists.
 *
 * Not offered by the backend yet. These report "unavailable" and change nothing:
 *   - editing or deleting a customer
 *   - editing or deleting a car
 *   - moving a partner back to "pending"
 */
export interface AdminAuthRepository {
  loginAdmin(input: AdminLoginInput): Promise<Admin>;
  /** The signed-in admin, or null when there is no admin session. */
  getAdmin(): Promise<Admin | null>;
  logoutAdmin(): Promise<void>;
}

export interface AdminCustomerRepository {
  getCustomers(query: AdminCustomerQuery): Promise<AdminCustomerPage>;
  /** Null when there is no customer with that id. */
  getCustomerById(id: string): Promise<AdminCustomerDetail | null>;
  getCustomerBookings(id: string, query: AdminCustomerBookingQuery): Promise<AdminCustomerBookingPage>;
  /** Returns the profile as the server stored it. A reason is required to suspend. */
  changeCustomerStatus(id: string, action: CustomerAction, reason?: string): Promise<AdminCustomerDetail>;
}

export interface AdminPartnerRepository {
  getPartners(): Promise<AdminPartnerRow[]>;
  getPartnerById(id: string): Promise<AdminPartnerDetail | null>;
  updatePartnerStatus(id: string, status: PartnerStatus): Promise<AdminPartnerRow>;
}

export interface AdminDashboardRepository {
  getDashboard(): Promise<AdminDashboard>;
}

/**
 * Approval workflow. Every call returns the updated car. The screens only offer the moves
 * below; the API itself does not currently refuse other moves.
 *
 *   pending   --approve--> approved        pending   --reject--> rejected
 *   rejected  --approve--> approved        approved  --suspend-> suspended
 *   suspended --activate-> approved
 */
export interface AdminCarRepository {
  getCars(): Promise<AdminCarView[]>;
  getCarById(id: string): Promise<AdminCarDetail | null>;
  getCarLocations(): Promise<AdminLocation[]>;
  updateCar(id: string, input: AdminCarUpdate): Promise<AdminCarView>;
  /** Generic move through the workflow. approveCar/rejectCar/suspendCar/activateCar are the named shortcuts. */
  updateCarStatus(id: string, status: Exclude<CarApprovalStatus, "pending">): Promise<AdminCarView>;
  approveCar(id: string): Promise<AdminCarView>;
  rejectCar(id: string): Promise<AdminCarView>;
  suspendCar(id: string): Promise<AdminCarView>;
  activateCar(id: string): Promise<AdminCarView>;
  deleteCar(id: string): Promise<void>;
}

/** Admins see every booking and may change its status. The API checks the transition; no payments or refunds here. */
export interface AdminReservationRepository {
  /** One page of bookings. Search, status, booking type and paging are done by the server. */
  listReservations(query: AdminReservationQuery): Promise<AdminReservationPage>;
  /** Counts over every booking, for the summary cards. */
  getReservationStats(): Promise<AdminReservationStats>;
  /** One request: customer, partner, car, amounts, payment block and status history. `null` when the booking does not exist. */
  getReservationById(id: string): Promise<AdminReservationDetail | null>;
  /** Approve, reject, complete or cancel. Rejecting and cancelling need a reason. Returns the updated booking as the server stored it. */
  setReservationStatus(id: string, status: ReservationStatus, reason?: string): Promise<AdminReservationDetail>;
}

/**
 * Platform settings and the admin's own account. Values come from and are saved to the API (PostgreSQL), never kept
 * in the browser. A save answers with the full, fresh state. Rejected input throws a ServiceError whose `details`
 * lists every message the API gave.
 */
export interface AdminSettingsRepository {
  getSettings(): Promise<AdminSettingsState>;
  /** Partial update: only the sections and fields in `patch` change. */
  updateSettings(patch: AdminSettingsPatch): Promise<AdminSettingsState>;
  uploadLogo(file: File, onProgress?: (percent: number) => void): Promise<AdminSettingsState>;
  removeLogo(): Promise<AdminSettingsState>;
  getProfile(): Promise<AdminProfile>;
  updateProfile(changes: AdminProfileUpdate): Promise<AdminProfile>;
  /** Also stores the fresh session token; the admin's other sessions end. Resolves with the API's confirmation. */
  changePassword(input: AdminPasswordChange): Promise<string>;
}

/**
 * Payments and refunds for the admin. Everything comes from the API (PayPal results are confirmed by the server, never by
 * this app). Endpoints: GET /admin/payments, /admin/payments/:id, POST /admin/payments/:id/refunds, GET /admin/refunds,
 * POST /admin/refunds/:id/verify, GET /admin/earnings.
 */
export interface AdminPaymentRepository {
  /** One page of payments. Only the status, method and reference filters exist on the server. */
  listPayments(query: AdminPaymentQuery): Promise<AdminPaymentPage>;
  /** Every payment matching the server filters, read page by page. `truncated` is true when there are more than were read. */
  listAllPayments(query: Omit<AdminPaymentQuery, "page" | "limit">): Promise<{ payments: AdminPayment[]; total: number; truncated: boolean }>;
  /** Null when there is no payment with that id. */
  getPayment(id: number): Promise<AdminPaymentDetail | null>;
  getPaymentStats(): Promise<AdminPaymentStats>;
  /** Amount omitted = refund everything still refundable. The server checks the amount and confirms the result with PayPal. */
  refundPayment(paymentId: number, request: AdminRefundRequest, idempotencyKey: string): Promise<{ refund: AdminRefund; replayed: boolean }>;
  listRefunds(query: AdminRefundQuery): Promise<AdminRefundPage>;
  /** Asks PayPal about a refund that is still pending and returns what the server then recorded. */
  verifyRefund(id: number): Promise<AdminRefund>;
  /** GET /admin/partners/:id/paypal. Null until the partner has been connected. */
  getPartnerPaypal(partnerId: number): Promise<AdminPaypalAccount | null>;
  /** POST /admin/partners/:id/paypal/onboarding-link. A PayPal page the partner completes to connect their seller account. */
  createPartnerPaypalLink(partnerId: number): Promise<string>;
  /** POST /admin/partners/:id/paypal/verify. PayPal confirms the account through the server; the result says whether it can take payments. */
  verifyPartnerPaypal(partnerId: number, merchantId: string): Promise<AdminPaypalAccount>;
}
