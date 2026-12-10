import type { Payment } from "./payment";
// API types: what the Node.js API sends and receives. Screens use the UI types in src/types and the mappers in src/services/mappers convert between the two.

export type Role = 'customer' | 'partner' | 'admin';

export interface User {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  avatar: string | null;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
  partner?: PartnerProfile | null;
}

export interface PartnerProfile {
  id: number;
  userId: number;
  companyName: string;
  address: string | null;
  status: 'pending' | 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
  name?: string;
  email?: string;
  phone?: string | null;
  avatar?: string | null;
}

export type CarType = 'Sedan' | 'SUV' | 'Hatchback' | 'Luxury' | 'Van' | 'Coupe' | 'Convertible' | 'Pickup';
export type Transmission = 'Automatic' | 'Manual';
export type FuelType = 'Petrol' | 'Diesel' | 'Hybrid' | 'Electric' | 'CNG';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'suspended';

export interface Car {
  id: number;
  partnerId: number;
  make: string;
  model: string;
  year: number;
  type: CarType;
  seats: number;
  doors: number;
  transmission: Transmission;
  fuelType: FuelType;
  dailyPrice: number;
  location: string;
  description: string | null;
  status: 'active' | 'inactive';
  approvalStatus: ApprovalStatus;
  partnerCompanyName: string;
  images: string[];
  features: string[];
  createdAt: string;
  updatedAt: string;
  /** Partner endpoints only: today's calendar status from the availability data. Independent of approvalStatus. */
  availabilityToday?: { date: string; status: 'available' | 'unavailable' | 'booked' };
}

export interface CarInput {
  make: string; model: string; year: number; type: CarType; seats: number; doors: number;
  transmission: Transmission; fuelType: FuelType; dailyPrice: number; location: string;
  description?: string; status?: 'active' | 'inactive'; images?: string[]; features?: string[];
}

export interface CarSearchFilters {
  location?: string; pickupDate?: string; returnDate?: string; carType?: string;
  minPrice?: number; maxPrice?: number; seats?: number; transmission?: string; fuelType?: string;
  sort?: 'newest' | 'price_asc' | 'price_desc' | 'year_desc'; page?: number; limit?: number;
  /** 'advance': the API checks the dates qualify for an advance reservation and leaves out cars that are taken. */
  bookingType?: 'advance';
}

export interface CarAvailability {
  carId: number;
  startDate: string;
  endDate: string;
  /** The server's "today" (business time zone). */
  today?: string;
  availableDates: string[];
  unavailableDates: string[];
  bookedDates: string[];
  /** Owner endpoints only: why each blocked day was blocked. Never sent by the public endpoint. */
  blockedDetails?: { date: string; reason: string | null; blockedAt?: string | null }[];
}

export type ReservationStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected';

/** 'advance' = pickup was at least the minimum lead time (24 h by default) after booking. Decided by the server. */
export type BookingType = 'standard' | 'advance';

export interface Reservation {
  id: number;
  customerId: number;
  partnerId: number;
  carId: number;
  pickupLocation: string;
  pickupDate: string;
  returnDate: string;
  status: ReservationStatus;
  dailyPrice: number;
  totalPrice: number;
  createdAt: string;
  updatedAt: string;
  carMake?: string; carModel?: string; carYear?: number; carType?: string; carImage?: string | null;
  partnerCompanyName?: string;
  customerName?: string; customerEmail?: string;
  /** Booking fields. Reservations created before the booking module have a reference and 00:00 times too. */
  bookingReference?: string;
  /** "HH:mm". `pickupDate` / `returnDate` stay "YYYY-MM-DD". */
  pickupTime?: string;
  returnTime?: string;
  /** Older API versions do not send it; treat a missing value as 'standard'. */
  bookingType?: BookingType;
  rentalDays?: number;
  subtotalAmount?: number;
  serviceFeeAmount?: number;
  taxAmount?: number;
  /** Latest reason given for a rejection or cancellation. */
  statusReason?: string | null;
  /** Details endpoints only. Names are included for partners and admins, never for customers. */
  history?: ReservationHistoryEntry[];
  canCancel?: boolean;
  /** Admin and partner views. */
  customerPhone?: string | null;
  partnerName?: string | null;
  partnerEmail?: string | null;
  partnerPhone?: string | null;
  carLocation?: string | null;
  /** Admin detail only (GET /admin/reservations/:id). */
  customerVerificationStatus?: 'not_submitted' | 'pending_review' | 'approved' | 'rejected' | 'resubmission_required';
  partnerStatus?: string | null;
  carSeats?: number | null;
  carTransmission?: string | null;
  carFuelType?: string | null;
  carStatus?: string | null;
  carApprovalStatus?: string | null;
  /** Platform commission recorded at booking time. Admin only; customers and partners never receive it. */
  commissionPercent?: number | null;
  commissionAmount?: number | null;
  /** Payment block of one booking: "not_connected" until a first online payment is recorded, then the payments themselves. */
  payment?: ReservationPayment;
}

export interface ReservationPayment {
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

/** GET /admin/reservations/stats */
export interface AdminReservationStatsResponse {
  total: number;
  pending: number;
  confirmed: number;
  completed: number;
  cancelled: number;
  rejected: number;
  advance: number;
  advancePending: number;
  upcomingAdvance: number;
  advanceNext7Days: number;
}

export interface ReservationHistoryEntry {
  id: number;
  fromStatus: ReservationStatus | null;
  toStatus: ReservationStatus;
  changedByRole: 'customer' | 'partner' | 'admin' | 'system';
  /** Admin detail and history only: the id of the user who made the change. */
  changedBy?: number | null;
  changedByName?: string | null;
  reason?: string | null;
  createdAt: string;
}

/** What the customer asks for. The server prices it and checks availability; nothing else is read from the request. */
export interface BookingWindowInput {
  carId: number;
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  /** Only ever 'advance': "refuse unless this really is an advance reservation". The server decides the stored type. */
  bookingType?: 'advance';
}

export interface PriceBreakdown {
  dailyPrice: number;
  rentalDays: number;
  subtotal: number;
  serviceFee: number;
  tax: number;
  total: number;
  serviceFeePercent: number;
  taxPercent: number;
}

/** POST /customers/me/reservations/quote. A conflict or invalid window is an error response, not a quote. */
export interface ReservationQuote {
  car: { id: number; make: string; model: string; year: number; location: string };
  pickupDate: string;
  pickupTime: string;
  returnDate: string;
  returnTime: string;
  pricing: PriceBreakdown;
  available: true;
  /** What a reservation for this window will be stored as. */
  bookingType?: BookingType;
  /** Whole hours between now and pickup. */
  leadHours?: number;
  advanceMinHours?: number;
  eligibility: {
    canBook: boolean;
    verificationStatus: 'not_submitted' | 'pending_review' | 'approved' | 'rejected' | 'resubmission_required';
    /** Why booking is blocked, ready to show. Null when canBook. */
    message: string | null;
  };
}

export interface AdminDashboard {
  stats: Record<string, number>;
  recentReservations: Array<Record<string, any>>;
  pendingCars: Array<Record<string, any>>;
}

// ---------------------------------------------------------------- admin: customers

export interface AdminCustomerListItem extends Omit<User, 'role' | 'partner'> {
  verificationId: number | null;
  verificationStatus: 'not_submitted' | 'pending_review' | 'approved' | 'rejected' | 'resubmission_required';
  reservationsCount: number;
}

export interface AdminCustomerProfile extends Omit<User, 'role' | 'partner'> {
  suspension: { reason: string | null; suspendedAt: string | null; suspendedBy: { id: number; name: string } | null } | null;
  lastReactivatedAt: string | null;
  verification: {
    status: AdminCustomerListItem['verificationStatus'];
    verificationId: number | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    reviewedBy: string | null;
    reason: string | null;
    documentsPurged: boolean;
  };
  bookings: { total: number; open: number; pending: number; confirmed: number; completed: number; cancelled: number; rejected: number };
  allowedActions: ('suspend' | 'activate' | 'reactivate')[];
  history: {
    id: number;
    action: 'suspended' | 'activated' | 'reactivated';
    fromStatus: User['status'];
    toStatus: User['status'];
    reason: string | null;
    createdAt: string;
    admin: { id: number; name: string } | null;
  }[];
}
