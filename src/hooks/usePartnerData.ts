"use client";

import { usePartnerAuth } from "@/components/partner/PartnerAuthProvider";
import { partnerData } from "@/services/partner";
import type { PartnerReservationFilters } from "@/types/partner";
import { useAsync } from "./useAsync";

/** Data hooks for the partner portal. Each one is scoped to the signed-in partner. */
function usePartnerId(): string {
  const { partner } = usePartnerAuth();
  return partner?.id ?? "";
}

export function usePartnerStats() {
  const id = usePartnerId();
  return useAsync(() => partnerData.getStats(id), [id]);
}

export function usePartnerCars() {
  const id = usePartnerId();
  return useAsync(() => partnerData.listCars(id), [id]);
}

export function usePartnerCar(carId: string) {
  const id = usePartnerId();
  return useAsync(() => partnerData.getCar(id, carId), [id, carId]);
}

export function usePartnerReservations(filters: PartnerReservationFilters = {}) {
  const id = usePartnerId();
  const { status, carId, search, bookingType } = filters;
  return useAsync(() => partnerData.listReservations(id, { status, carId, search, bookingType }), [id, status, carId, search, bookingType]);
}

export function usePartnerReservation(reservationId: string) {
  const id = usePartnerId();
  return useAsync(() => partnerData.getReservation(id, reservationId), [id, reservationId]);
}

export function usePartnerEarningsTotals() {
  const id = usePartnerId();
  return useAsync(() => partnerData.getEarningsTotals(id), [id]);
}

export function usePartnerBookingEarnings(page: number) {
  const id = usePartnerId();
  return useAsync(() => partnerData.listBookingEarnings(id, page), [id, page]);
}

export function usePartnerEarningEntries(reservationId: string) {
  const id = usePartnerId();
  return useAsync(() => partnerData.getBookingEarnings(id, reservationId), [id, reservationId]);
}
