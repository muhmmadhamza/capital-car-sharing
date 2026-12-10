import type { Payment } from "@/types/payment";
import type { BookingType, WallClock } from "./booking";
import type { CarBodyType } from "./car";
import type { ReservationStatus, StatusHistoryEntry } from "./reservation";
import type { VerificationStatus } from "./verification";

/**
 * Types for the ADMIN module. Customers, partners, cars and reservations are
 * named Admin* because src/types/{customer,partner,car,reservation}.ts already
 * describe the same records from the customer and partner side. Keeping them
 * separate means the admin module never changes what those areas can see.
 *
 * They mirror the future PostgreSQL tables (`admins`, `customers`, `partners`,
 * `partner_cars`, `reservations`). Password hashes never reach the browser.
 */

// ---------------------------------------------------------------- admin account

export type AdminRole = "super_admin" | "admin" | "support";

export interface Admin {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
}

export interface AdminLoginInput {
  email: string;
  password: string;
  /** Keep the session after the browser closes. */
  remember: boolean;
}

// -------------------------------------------------------------------- customers

export type CustomerStatus = "active" | "suspended";

export interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
  status: CustomerStatus;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

/** The three status calls. "activate" and "reactivate" both lift a suspension; history records which was chosen. */
export type CustomerAction = "suspend" | "activate" | "reactivate";

export interface AdminCustomerQuery {
  page: number;
  limit: number;
  /** Name, email or phone. */
  search?: string;
  status?: CustomerStatus | "all";
  verificationStatus?: VerificationStatus | "all";
}

export interface AdminCustomerBookingQuery {
  page: number;
  limit: number;
  status?: ReservationStatus | "all";
}

/** Summary only. Documents and personal details stay on the verification review page. */
export interface AdminCustomerVerification {
  status: VerificationStatus;
  verificationId: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  /** The message the customer was shown. */
  reason: string | null;
  documentsPurged: boolean;
}

export interface AdminCustomerStatusChange {
  id: string;
  action: "suspended" | "activated" | "reactivated";
  reason: string | null;
  createdAt: string;
  adminName: string | null;
}

// --------------------------------------------------------------------- partners

export type PartnerStatus = "active" | "pending" | "suspended";

export interface AdminPartner {
  id: string;
  /** Contact person. */
  name: string;
  companyName: string;
  email: string;
  phone: string;
  status: PartnerStatus;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

// ------------------------------------------------------------------------- cars

/** What the car is doing: open for rent, out on a rental, or paused by the owner. */
export type AdminCarStatus = "available" | "booked" | "unavailable";

/**
 * Whether Capital Car Sharing allows the listing on the platform.
 *
 *   pending   -> approved   (Approve)
 *   pending   -> rejected   (Reject)
 *   rejected  -> approved   (Approve again after a re-review)
 *   approved  -> suspended  (Suspend)
 *   suspended -> approved   (Activate)
 */
export type CarApprovalStatus = "pending" | "approved" | "rejected" | "suspended";

/** What an admin sees as the car's single "Car status", derived from approval + availability. */
export type AdminCarListStatus = "active" | "pending" | "unavailable" | "suspended" | "rejected";

/** A pickup branch. Cars and reservations point at one. */
export interface AdminLocation {
  id: string;
  name: string;
}

export interface AdminCar {
  id: string;
  partnerId: string;
  make: string;
  model: string;
  year: number;
  /** Car type: sedan, SUV, hatchback or coupe. */
  bodyType: CarBodyType;
  /** Pickup branch, see AdminLocation. */
  locationId: string;
  /** Paint colour for the placeholder illustration until real photos exist. */
  paint: string;
  /** Optional photo. Leave empty to show the placeholder illustration. */
  imageSrc?: string;
  dailyPrice: number;
  status: AdminCarStatus;
  approvalStatus: CarApprovalStatus;
  /** ISO 8601 timestamp. */
  createdAt: string;
}

/** Fields an admin may change on a car (approval status has its own calls). */
export interface AdminCarUpdate {
  make: string;
  model: string;
  year: number;
  bodyType: CarBodyType;
  locationId: string;
  dailyPrice: number;
  /** Owner-controlled availability. "booked" is derived from reservations and cannot be set. */
  status: Exclude<AdminCarStatus, "booked">;
}

// ----------------------------------------------------------------- reservations

export interface AdminReservation {
  id: string;
  customerId: string;
  partnerId: string;
  carId: string;
  pickupLocation: string;
  pickupDate: WallClock;
  returnDate: WallClock;
  /** Same lifecycle as the customer and partner areas. */
  status: ReservationStatus;
  /** "advance" when booked at least the minimum lead time ahead of pickup. */
  bookingType: BookingType;
  /** Price per day at the time of booking. Later price changes never alter it. */
  dailyPrice: number;
  totalPrice: number;
  /** ISO 8601 timestamp. */
  createdAt: string;
  /** Unique booking reference, e.g. "CCS-261108-K7M2X". */
  bookingReference?: string;
  /** Why the booking was rejected or cancelled. */
  statusReason?: string;
}

// ------------------------------------------------------------------------ views

/** A reservation joined with the names an admin list needs. */
export interface AdminReservationView extends AdminReservation {
  customerName: string;
  partnerName: string;
  carName: string;
}

/** A car joined with its owner and how often it has been booked. */
export interface AdminCarView extends AdminCar {
  partnerName: string;
  /** Resolved from locationId. */
  locationName: string;
  reservationCount: number;
}

/** One car with its owner and booking history, for /admin/cars/:id. */
export interface AdminCarDetail extends AdminCarView {
  /** Every photo the partner uploaded, in display order. */
  images: string[];
  seats: number;
  doors: number;
  transmission: string;
  fuelType: string;
  description: string;
  features: string[];
  partner: AdminPartner;
  reservations: AdminReservationView[];
}

/** One reservation with every related record resolved, for /admin/reservations/:id. */
/** The booking's payment block from the server. `status` is "not_connected" until the first online payment is recorded; `records` are those payments. */
export interface AdminPaymentSummary {
  status: string;
  method: string | null;
  currency: string | null;
  /** Null once the booking has payment records. */
  message: string | null;
  amounts: {
    dailyPrice: number | null;
    rentalDays: number | null;
    subtotal: number | null;
    serviceFee: number | null;
    tax: number | null;
    total: number | null;
    commissionPercent: number | null;
    commissionAmount: number | null;
  };
  records: Payment[];
}

/** The amounts recorded when the booking was made. Optional parts are missing on bookings that predate the pricing columns. */
export interface AdminReservationPricing {
  dailyPrice: number;
  days: number;
  subtotal?: number;
  serviceFee?: number;
  tax?: number;
  total: number;
  commissionPercent?: number;
  commissionAmount?: number;
}

/** One reservation with its customer, partner, car, amounts, payment block and history, all from the one detail request. */
export interface AdminReservationDetail extends AdminReservationView {
  customer: Pick<AdminCustomer, "id" | "name" | "email" | "phone"> & { verificationStatus?: VerificationStatus };
  partner: Pick<AdminPartner, "id" | "name" | "companyName" | "email" | "phone"> & { status?: PartnerStatus };
  car: Pick<AdminCar, "id" | "make" | "model" | "year" | "bodyType" | "paint" | "imageSrc"> & {
    seats?: number;
    transmission?: string;
    fuelType?: string;
    /** The car's own status on the platform (e.g. "active"). */
    status?: string;
    approvalStatus?: CarApprovalStatus;
  };
  /** The car's location, falling back to the pickup location. */
  carLocationName: string;
  /** Billable days, same rule as the customer and partner areas. */
  days: number;
  pricing: AdminReservationPricing;
  payment: AdminPaymentSummary;
  /** Every status change, oldest first, with who made it. */
  history: StatusHistoryEntry[];
}

/** What the admin list asks the server for. */
export interface AdminReservationQuery {
  page: number;
  limit: number;
  /** Booking id (42 or #42), reference, customer, car, partner or pickup location. */
  search?: string;
  status?: ReservationStatus | "all";
  bookingType?: BookingType | "all";
}

export interface AdminReservationPage {
  rows: AdminReservationView[];
  page: number;
  totalPages: number;
  total: number;
}

/** Counts over every booking, for the summary cards. */
export interface AdminReservationStats {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  rejected: number;
  advance: number;
  upcomingAdvance: number;
}

export interface AdminCustomerRow extends AdminCustomer {
  reservationCount: number;
  verificationStatus: VerificationStatus;
}

/** One page of the customer list. */
export interface AdminCustomerPage {
  rows: AdminCustomerRow[];
  /** Totals for the whole customer base, whatever the filters. */
  counts: Record<CustomerStatus, number>;
  page: number;
  totalPages: number;
  total: number;
}

export interface AdminCustomerDetail extends AdminCustomer {
  updatedAt: string;
  /** Null while the account is active. Its fields are null for suspensions made before history was recorded. */
  suspension: { reason: string | null; suspendedAt: string | null; suspendedBy: string | null } | null;
  verification: AdminCustomerVerification;
  /** `open` = bookings still holding a car (pending or confirmed). */
  bookings: Record<ReservationStatus, number> & { total: number; open: number };
  allowedActions: CustomerAction[];
  /** Newest first. */
  history: AdminCustomerStatusChange[];
}

export interface AdminCustomerBookingPage {
  rows: AdminReservationView[];
  page: number;
  totalPages: number;
  total: number;
}

export interface AdminPartnerRow extends AdminPartner {
  carCount: number;
  reservationCount: number;
}

export interface AdminPartnerDetail extends AdminPartnerRow {
  cars: AdminCarView[];
  reservations: AdminReservationView[];
}

// --------------------------------------------------------------------- settings

/**
 * Platform settings as the API returns them (GET /admin/settings). The sections match the single-row
 * `platform_settings` table. Optional text is `null` when it has not been set.
 */
export interface AdminGeneralSettings {
  platformName: string;
  websiteUrl: string | null;
  description: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactHours: string | null;
  address: string | null;
  /** Read-only here: changed only through the logo upload and remove calls. */
  logoUrl: string | null;
}

export interface AdminBookingSettings {
  /** Shortest booking, in hours. */
  minBookingHours: number;
  /** Longest booking, in days. */
  maxBookingDays: number;
  /** How far ahead a pickup may be, in days. */
  maxAdvanceDays: number;
  /** Fewest hours between now and pickup for an advance reservation. */
  advanceMinHours: number;
  /** A confirmed booking can be cancelled by the customer until this many hours before pickup. */
  cancelMinHours: number;
}

export interface AdminPricingSettings {
  /** ISO 4217 code. */
  currency: string;
  /** Suggested daily price. `null` means no suggestion. */
  defaultDailyRate: number | null;
  serviceFeePercent: number;
  taxPercent: number;
  platformCommissionPercent: number;
}

export interface AdminNotificationSettings {
  emailEnabled: boolean;
  customerBookingEmails: boolean;
  partnerBookingEmails: boolean;
  customerVerificationEmails: boolean;
}

export interface AdminSettings {
  general: AdminGeneralSettings;
  booking: AdminBookingSettings;
  pricing: AdminPricingSettings;
  notifications: AdminNotificationSettings;
}

export interface NumberLimit {
  min: number;
  max: number;
}

/** Bounds the API enforces. The form reads them from the API so the two never disagree. */
export interface AdminSettingsLimits {
  minBookingHours: NumberLimit;
  maxBookingDays: NumberLimit;
  maxAdvanceDays: NumberLimit;
  advanceMinHours: NumberLimit;
  cancelMinHours: NumberLimit;
  percent: NumberLimit;
  dailyRate: NumberLimit;
}

export interface AdminSettingsMeta {
  /** ISO 8601 timestamp of the last save. */
  updatedAt: string | null;
  updatedBy: { id: number; name: string | null } | null;
  /** False when the server has no outgoing email set up (SMTP_*), so no email can be sent. */
  emailProviderConfigured: boolean;
  limits: AdminSettingsLimits;
}

/** Everything a settings call returns: the values, facts about them, and things the admin should know. */
export interface AdminSettingsState {
  settings: AdminSettings;
  meta: AdminSettingsMeta;
  warnings: string[];
}

/** A partial update. Only the sections and fields present are changed. `logoUrl` is not part of it. */
export interface AdminSettingsPatch {
  general?: Partial<Omit<AdminGeneralSettings, "logoUrl">>;
  booking?: Partial<AdminBookingSettings>;
  pricing?: Partial<AdminPricingSettings>;
  notifications?: Partial<AdminNotificationSettings>;
}

/** The signed-in admin's own account (Settings > Security). */
export interface AdminProfile {
  id: string;
  name: string;
  email: string;
  /** Empty when none is set. */
  phone: string;
}

export interface AdminProfileUpdate {
  name?: string;
  phone?: string;
}

export interface AdminPasswordChange {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

// -------------------------------------------------------------------- dashboard

export interface AdminStats {
  totalCustomers: number;
  totalPartners: number;
  totalCars: number;
  availableCars: number;
  bookedCars: number;
  totalReservations: number;
  /** Waiting for a partner's decision. */
  pendingReservations: number;
  /** Approved and not finished. */
  confirmedReservations: number;
  completedReservations: number;
  cancelledReservations: number;
  rejectedReservations: number;
  /** Advance reservations, whatever their status. */
  advanceReservations: number;
  /** Advance reservations still ahead: pending or confirmed, pickup not passed. */
  upcomingAdvanceReservations: number;
}

/** Counts that need an admin's attention. */
export interface AdminAttention {
  pendingPartners: number;
  pendingCars: number;
  inactiveCustomers: number;
}

export type ActivityType = "customer_registered" | "partner_registered" | "car_added" | "reservation_created";

export type ActivityStatus = CustomerStatus | PartnerStatus | CarApprovalStatus | ReservationStatus;

export interface AdminActivity {
  id: string;
  type: ActivityType;
  /** Who or what it is about: a person, a company, a car or a reservation. */
  name: string;
  /** One line of context, e.g. the owner of a new car. */
  detail: string;
  /** ISO 8601 timestamp. */
  occurredAt: string;
  /** Current status of the record the activity is about. */
  status: ActivityStatus;
  /** Where the admin can open the record, when a page for it exists. */
  href?: string;
}

export interface AdminDashboard {
  stats: AdminStats;
  attention: AdminAttention;
  activity: AdminActivity[];
}
