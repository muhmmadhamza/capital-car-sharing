import { api, tokenStore, type ApiMeta } from '@/lib/api-client';
import type { AdminPasswordChange, AdminSettingsPatch, AdminSettingsState } from '@/types/admin';
import type { AdminDashboard, Car, PartnerProfile, Reservation, ReservationStatus, User } from '@/types/api';

type Page = { page?: number; limit?: number; status?: string };

export const adminService = {
  async getDashboard(): Promise<AdminDashboard> {
    const { data } = await api.get<AdminDashboard>('/admin/dashboard');
    return data;
  },

  async getCustomers(p: Page & { search?: string } = {}): Promise<{ customers: User[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ customers: User[] }>('/admin/customers', p);
    return { customers: data.customers, meta };
  },

  async getPartners(p: Page = {}): Promise<{ partners: PartnerProfile[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ partners: PartnerProfile[] }>('/admin/partners', p);
    return { partners: data.partners, meta };
  },

  async getCars(p: Page & { approvalStatus?: string; partnerId?: number } = {}): Promise<{ cars: Car[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ cars: Car[] }>('/admin/cars', p);
    return { cars: data.cars, meta };
  },

  async getReservations(p: Page & { status?: ReservationStatus; customerId?: number; carId?: number; partnerId?: number; search?: string } = {}): Promise<{ reservations: Reservation[]; meta?: ApiMeta }> {
    const { data, meta } = await api.get<{ reservations: Reservation[] }>('/admin/reservations', p);
    return { reservations: data.reservations, meta };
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
