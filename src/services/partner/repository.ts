import type { ApiMeta } from "@/lib/api-client";
import type { DateKey } from "@/types/booking";
import type { BookingEarning, EarningEntry, EarningsTotals } from "@/types/payment";
import type {
  Availability,
  BlockedRange,
  PartnerCarInput,
  PartnerCarView,
  PartnerReservationFilters,
  PartnerReservationView,
  PartnerStats,
  PartnerCarStatus,
} from "@/types/partner";

/**
 * Data-access contract for everything a partner manages: cars, availability
 * and reservations. The UI only calls src/services/partner.
 *
 * Every call is scoped to the signed-in partner by the session token; the
 * `partnerId` arguments are kept so screens can tell which partner a result
 * belongs to, and the API ignores anything the browser sends as an id.
 *
 * Implemented by ./api-repository.ts on top of src/services/api/partner.service.ts:
 *   GET    /partners/me/cars                 POST /partners/me/cars
 *   GET    /partners/me/cars/:id             PUT  /partners/me/cars/:id
 *   DELETE /partners/me/cars/:id
 *   POST   /partners/me/cars/:id/images   (photo for an existing car)    POST /partners/me/car-images   (new car)
 *   GET    /partners/me/cars/:id/availability?startDate=&endDate=   (calendar of an own car, published or not)
 *   PUT    /partners/me/cars/:id/availability   { dates, status, reason? }   (409 when a day is booked, 422 for past dates)
 *   GET    /partners/me/reservations?status=&carId=&search=     (own cars only)
 *   GET    /partners/me/reservations/stats    GET /partners/me/reservations/:id   (404 for anyone else's)
 *   PATCH  /partners/me/reservations/:id/approve | /reject {reason} | /complete
 *   GET    /partners/me/earnings        /earnings/bookings        /earnings/bookings/:id   (read-only ledger)
 *
 * The server checks ownership and the status transition on every call; the screens only offer valid actions.
 */
export interface PartnerDataRepository {
  getStats(partnerId: string): Promise<PartnerStats>;

  listCars(partnerId: string): Promise<PartnerCarView[]>;
  getCar(partnerId: string, carId: string): Promise<PartnerCarView | null>;
  createCar(partnerId: string, input: PartnerCarInput): Promise<PartnerCarView>;
  updateCar(partnerId: string, carId: string, input: PartnerCarInput, listingStatus?: PartnerCarStatus): Promise<PartnerCarView>;
  deleteCar(partnerId: string, carId: string): Promise<void>;
  /**
   * Uploads a photo and returns its URL. Pass `carId` when the car already exists so the photo is saved
   * to it immediately; otherwise the URL is saved with the car by createCar. `onProgress` gets 0-100.
   */
  uploadCarImage(file: File, opts?: { carId?: string; onProgress?: (percent: number) => void }): Promise<string>;

  /** One row per day of the month, with "booked" days included and read-only. */
  getAvailability(partnerId: string, carId: string, month: DateKey): Promise<Availability[]>;
  /** Marks days available or unavailable. Rejects the whole request if any day is booked. */
  setAvailability(partnerId: string, carId: string, dates: DateKey[], status: "available" | "unavailable", reason?: string): Promise<void>;
  /** The days the owner blocked from today on (up to a year), grouped into ranges with their reasons. */
  listBlockedRanges(partnerId: string, carId: string): Promise<BlockedRange[]>;

  listReservations(partnerId: string, filters?: PartnerReservationFilters): Promise<PartnerReservationView[]>;
  /** Includes the status history. */
  getReservation(partnerId: string, reservationId: string): Promise<PartnerReservationView | null>;
  /** Each returns the updated booking. The server refuses invalid changes (409) and unknown or foreign ids (404). */
  approveReservation(partnerId: string, reservationId: string): Promise<PartnerReservationView>;
  rejectReservation(partnerId: string, reservationId: string, reason: string): Promise<PartnerReservationView>;
  completeReservation(partnerId: string, reservationId: string): Promise<PartnerReservationView>;

  /** One entry per currency; empty until a customer has paid. */
  getEarningsTotals(partnerId: string): Promise<EarningsTotals[]>;
  listBookingEarnings(partnerId: string, page: number): Promise<{ bookings: BookingEarning[]; meta?: ApiMeta }>;
  /** Payments and refunds of one booking, oldest first. */
  getBookingEarnings(partnerId: string, reservationId: string): Promise<EarningEntry[]>;
}
