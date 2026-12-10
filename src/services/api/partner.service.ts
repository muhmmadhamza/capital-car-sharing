import { api } from '@/lib/api-client';
import type { ApiMeta } from '@/lib/api-client';
import type { BookingEarning, EarningEntry, EarningsTotals } from '@/types/payment';
import type { BookingType, Car, CarAvailability, CarInput, PartnerProfile, Reservation, ReservationStatus } from '@/types/api';

/** Counts for the partner dashboard. The advance fields are missing when the API predates advance reservations. */
interface ReservationStats {
  total: number; pending: number; confirmed: number; completed: number; cancelled: number; rejected: number; upcoming: number;
  advance?: number; advancePending?: number; upcomingAdvance?: number; advanceNext7Days?: number;
}

export const partnerService = {
  /** Bookings on the partner's own cars. The server scopes this to the signed-in partner. */
  async listReservations(params: { status?: ReservationStatus; carId?: string; search?: string; limit?: number; bookingType?: BookingType } = {}): Promise<{ reservations: Reservation[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ reservations: Reservation[] }>('/partners/me/reservations', params);
    return { reservations: data.reservations, meta };
  },

  async getReservationStats(): Promise<ReservationStats> {
    const { data } = await api.get<{ stats: ReservationStats }>('/partners/me/reservations/stats');
    return data.stats;
  },

  async getReservation(id: number | string): Promise<Reservation> {
    const { data } = await api.get<{ reservation: Reservation }>(`/partners/me/reservations/${id}`);
    return data.reservation;
  },

  async approveReservation(id: number | string): Promise<Reservation> {
    const { data } = await api.patch<{ reservation: Reservation }>(`/partners/me/reservations/${id}/approve`, {});
    return data.reservation;
  },

  async rejectReservation(id: number | string, reason: string): Promise<Reservation> {
    const { data } = await api.patch<{ reservation: Reservation }>(`/partners/me/reservations/${id}/reject`, { reason });
    return data.reservation;
  },

  async completeReservation(id: number | string): Promise<Reservation> {
    const { data } = await api.patch<{ reservation: Reservation }>(`/partners/me/reservations/${id}/complete`, {});
    return data.reservation;
  },

  /** The partner's own ledger; the partner comes from the session. */
  async getEarningsTotals(): Promise<EarningsTotals[]> {
    const { data } = await api.get<{ totals: EarningsTotals[] }>('/partners/me/earnings');
    return data.totals;
  },

  async listBookingEarnings(params: { page?: number; limit?: number } = {}): Promise<{ bookings: BookingEarning[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ bookings: BookingEarning[] }>('/partners/me/earnings/bookings', params);
    return { bookings: data.bookings, meta };
  },

  async getBookingEarnings(reservationId: number): Promise<EarningEntry[]> {
    const { data } = await api.get<{ entries: EarningEntry[] }>(`/partners/me/earnings/bookings/${reservationId}`);
    return data.entries;
  },

  async getProfile(): Promise<PartnerProfile> {
    const { data } = await api.get<{ partner: PartnerProfile }>('/partners/me');
    return data.partner;
  },

  async updateProfile(input: Partial<{ name: string; phone: string; avatar: string | null; companyName: string; address: string }>): Promise<PartnerProfile> {
    const { data } = await api.put<{ partner: PartnerProfile }>('/partners/me', input);
    return data.partner;
  },

  async listCars(): Promise<Car[]> {
    const { data } = await api.get<{ cars: Car[] }>('/partners/me/cars');
    return data.cars;
  },

  async getCar(id: number | string): Promise<Car> {
    const { data } = await api.get<{ car: Car }>(`/partners/me/cars/${id}`);
    return data.car;
  },

  async createCar(input: CarInput): Promise<Car> {
    const { data } = await api.post<{ car: Car }>('/partners/me/cars', input);
    return data.car;
  },

  async updateCar(id: number | string, input: Partial<CarInput>): Promise<Car> {
    const { data } = await api.put<{ car: Car }>(`/partners/me/cars/${id}`, input);
    return data.car;
  },

  async deleteCar(id: number | string): Promise<{ deleted?: boolean; deactivated?: boolean }> {
    const { data } = await api.delete<{ deleted?: boolean; deactivated?: boolean }>(`/partners/me/cars/${id}`);
    return data;
  },

  /**
   * Uploads one photo and returns its public URL.
   * With a car id the photo is saved to that car straight away; without one (a car that is not saved yet)
   * the file is only stored and the URL is saved together with the car.
   */
  async uploadCarImage(file: File, opts: { carId?: number; onProgress?: (percent: number) => void } = {}): Promise<string> {
    const path = opts.carId ? `/partners/me/cars/${opts.carId}/images` : "/partners/me/car-images";
    const { data } = await api.upload<{ image: { url: string } }>(path, file, { onProgress: opts.onProgress });
    return data.image.url;
  },

  /** Calendar of one of the partner's own cars. Works whether or not the car is published yet. */
  async getCarAvailability(id: number | string, range?: { startDate?: string; endDate?: string }): Promise<CarAvailability> {
    const { data } = await api.get<CarAvailability>(`/partners/me/cars/${id}/availability`, range);
    return data;
  },

  /** Blocks ('unavailable', optional reason) or re-opens ('available') days. Booked days are refused with 409. */
  async setCarAvailability(id: number | string, dates: string[], status: 'available' | 'unavailable', reason?: string): Promise<CarAvailability> {
    const body: { dates: string[]; status: string; reason?: string } = { dates, status };
    if (reason && reason.trim()) body.reason = reason.trim();
    const { data } = await api.put<CarAvailability>(`/partners/me/cars/${id}/availability`, body);
    return data;
  },
};
