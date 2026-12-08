import { api, tokenStore, type ApiMeta } from '@/lib/api-client';
import type { AdminPasswordChange, AdminSettingsPatch, AdminSettingsState } from '@/types/admin';
import type { AdminCustomerListItem, AdminCustomerProfile, AdminDashboard, AdminReservationStatsResponse, Car, PartnerProfile, Reservation, ReservationHistoryEntry, ReservationStatus } from '@/types/api';

type Page = { page?: number; limit?: number; status?: string };

export const adminService = {
  async getDashboard(): Promise<AdminDashboard> {
    const { data } = await api.get<AdminDashboard>('/admin/dashboard');
    return data;
  },

  async getCustomers(
    p: Page & { search?: string; verificationStatus?: string } = {},
  ): Promise<{ customers: AdminCustomerListItem[]; counts: { active: number; suspended: number }; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ customers: AdminCustomerListItem[]; counts: { active: number; suspended: number } }>('/admin/customers', p);
    return { customers: data.customers, counts: data.counts, meta };
  },

  async getCustomer(id: number): Promise<AdminCustomerProfile> {
    return (await api.get<{ customer: AdminCustomerProfile }>(`/admin/customers/${id}`)).data.customer;
  },

  async getCustomerReservations(id: number, p: Page = {}): Promise<{ reservations: Reservation[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ reservations: Reservation[] }>(`/admin/customers/${id}/reservations`, p);
    return { reservations: data.reservations, meta };
  },

  /** A reason is required to suspend and optional otherwise. Answers with the updated profile; 409 if already in that state. */
  async changeCustomerStatus(id: number, action: 'suspend' | 'activate' | 'reactivate', reason?: string): Promise<AdminCustomerProfile> {
    return (await api.patch<{ customer: AdminCustomerProfile }>(`/admin/customers/${id}/${action}`, reason ? { reason } : {})).data.customer;
  },

  async getPartners(p: Page = {}): Promise<{ partners: PartnerProfile[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ partners: PartnerProfile[] }>('/admin/partners', p);
    return { partners: data.partners, meta };
  },

  async getCars(p: Page & { approvalStatus?: string; partnerId?: number } = {}): Promise<{ cars: Car[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ cars: Car[] }>('/admin/cars', p);
    return { cars: data.cars, meta };
  },

  async getReservations(p: Page & { status?: ReservationStatus; customerId?: number; carId?: number; partnerId?: number; search?: string; bookingType?: 'standard' | 'advance' } = {}): Promise<{ reservations: Reservation[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ reservations: Reservation[] }>('/admin/reservations', p);
    return { reservations: data.reservations, meta };
  },

  /** Counts per status plus the advance counts, over every booking. */
  async getReservationStats(): Promise<AdminReservationStatsResponse> {
    return (await api.get<{ stats: AdminReservationStatsResponse }>('/admin/reservations/stats')).data.stats;
  },

  /** Status history of one booking, oldest first. The detail response carries the same entries. */
  async getReservationHistory(id: number | string): Promise<ReservationHistoryEntry[]> {
    return (await api.get<{ history: ReservationHistoryEntry[] }>(`/admin/reservations/${id}/history`)).data.history;
  },

  /** pending -> confirmed. The reason is optional. */
  async approveReservation(id: number | string, reason?: string): Promise<Reservation> {
    return (await api.patch<{ reservation: Reservation }>(`/admin/reservations/${id}/approve`, reason ? { reason } : {})).data.reservation;
  },

  /** pending -> rejected. A reason of 3 to 500 characters is required. */
  async rejectReservation(id: number | string, reason: string): Promise<Reservation> {
    return (await api.patch<{ reservation: Reservation }>(`/admin/reservations/${id}/reject`, { reason })).data.reservation;
  },

  /** pending or confirmed -> cancelled. A reason of 3 to 500 characters is required. */
  async cancelReservation(id: number | string, reason: string): Promise<Reservation> {
    return (await api.patch<{ reservation: Reservation }>(`/admin/reservations/${id}/cancel`, { reason })).data.reservation;
  },

  /** One booking with customer, partner and car details and its full status history. */
  async getReservation(id: number | string): Promise<Reservation> {
    return (await api.get<{ reservation: Reservation }>(`/admin/reservations/${id}`)).data.reservation;
  },

  /** The server checks the transition and the role; cancelling and rejecting need a reason. */
  async setReservationStatus(id: number | string, status: ReservationStatus, reason?: string): Promise<Reservation> {
    return (await api.patch<{ reservation: Reservation }>(`/admin/reservations/${id}/status`, reason ? { status, reason } : { status })).data.reservation;
  },

  async approveCar(id: number): Promise<Car> {
    return (await api.patch<{ car: Car }>(`/admin/cars/${id}/approve`)).data.car;
  },
  async rejectCar(id: number): Promise<Car> {
    return (await api.patch<{ car: Car }>(`/admin/cars/${id}/reject`)).data.car;
  },
  async suspendCar(id: number): Promise<Car> {
    return (await api.patch<{ car: Car }>(`/admin/cars/${id}/suspend`)).data.car;
  },
  async suspendPartner(id: number) {
    return (await api.patch<{ partner: { id: number; status: string } }>(`/admin/partners/${id}/suspend`)).data.partner;
  },
  async activatePartner(id: number) {
    return (await api.patch<{ partner: { id: number; status: string } }>(`/admin/partners/${id}/activate`)).data.partner;
  },

  // ------------------------------------------------------------------ settings

  async getSettings(): Promise<AdminSettingsState> {
    return (await api.get<AdminSettingsState>('/admin/settings')).data;
  },

  /** Partial update: { general?, booking?, pricing?, notifications? }. Answers 422 with every problem found. */
  async updateSettings(patch: AdminSettingsPatch): Promise<AdminSettingsState> {
    return (await api.patch<AdminSettingsState>('/admin/settings', patch)).data;
  },

  /** Multipart field "image" (JPG, PNG or WebP). Replaces the previous logo. */
  async uploadLogo(file: File, onProgress?: (percent: number) => void): Promise<AdminSettingsState> {
    return (await api.upload<AdminSettingsState>('/admin/settings/logo', file, { field: 'image', onProgress })).data;
  },

  async removeLogo(): Promise<AdminSettingsState> {
    return (await api.delete<AdminSettingsState>('/admin/settings/logo')).data;
  },

  async getProfile(): Promise<AdminAccount> {
    return (await api.get<{ profile: AdminAccount }>('/admin/settings/profile')).data.profile;
  },

  async updateProfile(changes: { name?: string; phone?: string }): Promise<AdminAccount> {
    return (await api.patch<{ profile: AdminAccount }>('/admin/settings/profile', changes)).data.profile;
  },

  /**
   * Changes the admin's password. The API ends the admin's other sessions and returns a fresh token,
   * which replaces the stored one so this session carries on.
   */
  async changePassword(input: AdminPasswordChange): Promise<string> {
    const { data } = await api.put<{ message: string; token: string }>('/admin/settings/password', input);
    if (data.token) tokenStore.refresh(data.token);
    return data.message;
  },
};

/** The admin's own row as the API sends it. */
export interface AdminAccount {
  id: number;
  name: string;
  email: string;
  phone: string | null;
}
