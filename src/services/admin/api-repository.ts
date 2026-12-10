import { nowWall, rentalDays } from "@/lib/date";
import { ApiError, tokenStore } from "@/lib/api-client";
import type { AdminCustomerProfile, Car as ApiCar, PartnerProfile, Reservation as ApiReservation, User } from "@/types/api";
import type {
  Admin,
  AdminActivity,
  AdminCar,
  AdminCarDetail,
  AdminCarView,
  AdminCustomer,
  AdminCustomerDetail,
  AdminCustomerRow,
  AdminDashboard,
  AdminLocation,
  AdminPartner,
  AdminPartnerDetail,
  AdminPartnerRow,
  AdminProfile,
  AdminReservation,
  AdminReservationDetail,
  AdminReservationView,
  CarApprovalStatus,
  PartnerStatus,
} from "@/types/admin";
import { adminService, type AdminAccount } from "../api/admin.service";
import { adminPaymentsService } from "../api/admin-payments.service";
import { authService } from "../api/auth.service";
import { PAGE_LIMIT, fetchAll } from "../api/paginate";
import { buildMoneyRows } from "@/features/admin/payments";
import type { AdminPayment, AdminPaymentQuery } from "@/types/payment";
import { guard, isServiceError, ServiceError, toLoginError, toServiceError, unavailable } from "../errors";
import { bodyTypeFromApi, locationFromText, locationsFromCars } from "../mappers/cars";
import { idOf, numericId, orEmpty, paintFor, toWallClock } from "../mappers/common";
import { mapHistory } from "../mappers/customer";
import type {
  AdminAuthRepository,
  AdminCarRepository,
  AdminCustomerRepository,
  AdminDashboardRepository,
  AdminPartnerRepository,
  AdminPaymentRepository,
  AdminReservationRepository,
  AdminSettingsRepository,
} from "./contracts";

// ------------------------------------------------------------------ loading

const loadCustomers = () => guard(() => fetchAll((page, limit) => adminService.getCustomers({ page, limit }).then(({ customers, meta }) => ({ items: customers, meta }))));
const loadPartners = () => guard(() => fetchAll((page, limit) => adminService.getPartners({ page, limit }).then(({ partners, meta }) => ({ items: partners, meta }))));
const loadCars = () => guard(() => fetchAll((page, limit) => adminService.getCars({ page, limit }).then(({ cars, meta }) => ({ items: cars, meta }))));
const loadReservations = () => guard(() => fetchAll((page, limit) => adminService.getReservations({ page, limit }).then(({ reservations, meta }) => ({ items: reservations, meta }))));

// ------------------------------------------------------------------ mapping

type ApiCustomer = Pick<User, "id" | "name" | "email" | "phone" | "status" | "createdAt">;

function toCustomer(u: ApiCustomer): AdminCustomer {
  return { id: idOf(u.id), name: u.name, email: u.email, phone: orEmpty(u.phone), status: u.status, createdAt: u.createdAt };
}

function toPartner(p: PartnerProfile): AdminPartner {
  return {
    id: idOf(p.id),
    name: orEmpty(p.name),
    companyName: orEmpty(p.companyName),
    email: orEmpty(p.email),
    phone: orEmpty(p.phone),
    status: p.status,
    createdAt: p.createdAt,
  };
}

function toCar(c: ApiCar): AdminCar {
  const id = idOf(c.id);
  return {
    id,
    partnerId: idOf(c.partnerId),
    make: c.make,
    model: c.model,
    year: c.year,
    bodyType: bodyTypeFromApi(c.type),
    locationId: locationFromText(c.location).id,
    paint: paintFor(id),
    imageSrc: c.images?.[0] || undefined,
    dailyPrice: c.dailyPrice,
    status: c.status === "active" ? "available" : "unavailable",
    approvalStatus: c.approvalStatus,
    createdAt: c.createdAt,
  };
}

function toReservation(r: ApiReservation): AdminReservation {
  return {
    id: idOf(r.id),
    customerId: idOf(r.customerId),
    partnerId: idOf(r.partnerId),
    carId: idOf(r.carId),
    pickupLocation: orEmpty(r.pickupLocation),
    pickupDate: toWallClock(r.pickupTime ? `${r.pickupDate.slice(0, 10)}T${r.pickupTime}` : r.pickupDate),
    returnDate: toWallClock(r.returnTime ? `${r.returnDate.slice(0, 10)}T${r.returnTime}` : r.returnDate),
    status: r.status,
    bookingType: r.bookingType ?? "standard",
    dailyPrice: r.dailyPrice,
    totalPrice: r.totalPrice,
    createdAt: r.createdAt,
    bookingReference: r.bookingReference,
    statusReason: r.statusReason || undefined,
  };
}

const carNameOf = (r: ApiReservation) => [r.carMake, r.carModel].filter(Boolean).join(" ").trim();

function toReservationView(r: ApiReservation): AdminReservationView {
  return { ...toReservation(r), customerName: orEmpty(r.customerName), partnerName: orEmpty(r.partnerCompanyName), carName: carNameOf(r) };
}

/** How many reservations each id has, and which cars are out on a rental right now. */
function reservationStats(reservations: ApiReservation[]) {
  const byCar = new Map<string, number>();
  const byPartner = new Map<string, number>();
  const rentedNow = new Set<string>();
  const now = nowWall();
  const bump = (m: Map<string, number>, k: string) => m.set(k, (m.get(k) ?? 0) + 1);
  for (const r of reservations) {
    bump(byCar, idOf(r.carId));
    bump(byPartner, idOf(r.partnerId));
    // Out on a rental: approved, and between pickup and return right now.
    if (r.status === "confirmed" && toReservation(r).pickupDate <= now && now < toReservation(r).returnDate) rentedNow.add(idOf(r.carId));
  }
  return { byCar, byPartner, rentedNow };
}
type Stats = ReturnType<typeof reservationStats>;

function toCarView(c: ApiCar, stats: Stats): AdminCarView {
  const car = toCar(c);
  return {
    ...car,
    status: stats.rentedNow.has(car.id) ? "booked" : car.status,
    partnerName: orEmpty(c.partnerCompanyName),
    locationName: orEmpty(c.location),
    reservationCount: stats.byCar.get(car.id) ?? 0,
  };
}

function toPartnerRow(p: PartnerProfile, cars: ApiCar[], stats: Stats): AdminPartnerRow {
  const id = idOf(p.id);
  return { ...toPartner(p), carCount: cars.filter((c) => idOf(c.partnerId) === id).length, reservationCount: stats.byPartner.get(id) ?? 0 };
}

const notFoundToNull = async <T>(load: () => Promise<T | null>): Promise<T | null> => {
  try {
    return await load();
  } catch (e) {
    if (isServiceError(e) && e.code === "not_found") return null;
    throw e;
  }
};

// --------------------------------------------------------------------- auth

const NOT_ADMIN = "This is not an admin account.";

export const apiAdminAuth: AdminAuthRepository = {
  async loginAdmin({ email, password, remember }) {
    let user;
    try {
      user = await authService.login(email, password, remember, "admin");
    } catch (e) {
      throw toLoginError(e);
    }
    if (user.role !== "admin") {
      tokenStore.clear();
      throw new ServiceError("invalid_credentials", NOT_ADMIN);
    }
    return toAdmin(user);
  },

  async getAdmin() {
    if (!authService.hasToken()) return null;
    try {
      const user = await authService.me();
      return user.role === "admin" ? toAdmin(user) : null;
    } catch (e) {
      const err = toServiceError(e);
      if (isServiceError(err) && (err.code === "unauthenticated" || err.code === "forbidden")) return null;
      throw err;
    }
  },

  async logoutAdmin() {
    await authService.logout().catch(() => undefined);
  },
};

// The API has a single "admin" role, so every signed-in admin is shown with it.
const toAdmin = (u: User): Admin => ({ id: idOf(u.id), name: u.name, email: u.email, role: "admin" });

// ---------------------------------------------------------------- customers

function toCustomerDetail(c: AdminCustomerProfile): AdminCustomerDetail {
  return {
    ...toCustomer(c),
    updatedAt: c.updatedAt,
    suspension: c.suspension
      ? { reason: c.suspension.reason, suspendedAt: c.suspension.suspendedAt, suspendedBy: c.suspension.suspendedBy?.name ?? null }
      : null,
    verification: { ...c.verification, verificationId: c.verification.verificationId === null ? null : idOf(c.verification.verificationId) },
    bookings: c.bookings,
    allowedActions: c.allowedActions,
    history: c.history.map((h) => ({ id: idOf(h.id), action: h.action, reason: h.reason, createdAt: h.createdAt, adminName: h.admin?.name ?? null })),
  };
}

function customerId(id: string): number {
  const n = numericId(id);
  if (n === null || n === 0) throw new ServiceError("not_found", "We could not find that customer.");
  return n;
}

export const apiAdminCustomers: AdminCustomerRepository = {
  async getCustomers({ page, limit, search, status, verificationStatus }) {
    const { customers, counts, meta } = await guard(() => adminService.getCustomers({ page, limit, search, status, verificationStatus }));
    return {
      rows: customers.map((c): AdminCustomerRow => ({ ...toCustomer(c), reservationCount: c.reservationsCount, verificationStatus: c.verificationStatus })),
      counts,
      page: meta?.page ?? page,
      totalPages: meta?.totalPages ?? 1,
      total: meta?.total ?? customers.length,
    };
  },

  async getCustomerById(id) {
    return notFoundToNull(async () => {
      const numeric = customerId(id);
      return toCustomerDetail(await guard(() => adminService.getCustomer(numeric)));
    });
  },

  async getCustomerBookings(id, { page, limit, status }) {
    const numeric = customerId(id);
    const { reservations, meta } = await guard(() =>
      adminService.getCustomerReservations(numeric, { page, limit, status: status === "all" ? undefined : status }),
    );
    return { rows: reservations.map(toReservationView), page: meta?.page ?? page, totalPages: meta?.totalPages ?? 1, total: meta?.total ?? reservations.length };
  },

  async changeCustomerStatus(id, action, reason) {
    const numeric = customerId(id);
    // The server checks the admin role, the current status and the reason; its 409/422 messages are shown as they are.
    return toCustomerDetail(await guard(() => adminService.changeCustomerStatus(numeric, action, reason)));
  },
};

// ----------------------------------------------------------------- partners

export const apiAdminPartners: AdminPartnerRepository = {
  async getPartners() {
    const [partners, cars, reservations] = await Promise.all([loadPartners(), loadCars(), loadReservations()]);
    const stats = reservationStats(reservations);
    return partners.map((p) => toPartnerRow(p, cars, stats));
  },

  async getPartnerById(id) {
    const [partners, cars, reservations] = await Promise.all([loadPartners(), loadCars(), loadReservations()]);
    const partner = partners.find((p) => idOf(p.id) === id);
    if (!partner) return null;
    const stats = reservationStats(reservations);
    return {
      ...toPartnerRow(partner, cars, stats),
      cars: cars.filter((c) => idOf(c.partnerId) === id).map((c) => toCarView(c, stats)),
      reservations: reservations.filter((r) => idOf(r.partnerId) === id).map(toReservationView),
    };
  },

  async updatePartnerStatus(id, status) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric)) throw new ServiceError("not_found", "We could not find that partner.");
    if (status === "pending") return unavailable("Moving a partner back to pending");
    await guard(() => (status === "active" ? adminService.activatePartner(numeric) : adminService.suspendPartner(numeric)), "conflict");
    // Read the partner back so the row shows exactly what the server stored.
    const [partners, cars, reservations] = await Promise.all([loadPartners(), loadCars(), loadReservations()]);
    const partner = partners.find((p) => idOf(p.id) === id);
    if (!partner) throw new ServiceError("not_found", "We could not find that partner.");
    return toPartnerRow(partner, cars, reservationStats(reservations));
  },
};

// ---------------------------------------------------------------- dashboard

const ACTIVITY_LIMIT = 8;

/**
 * Computed from the same lists the admin screens use, so the numbers can never disagree
 * with the tables. Swap for GET /admin/dashboard once its `stats` keys are fixed in the contract.
 */
export const apiAdminDashboard: AdminDashboardRepository = {
  async getDashboard(): Promise<AdminDashboard> {
    const [customers, partners, cars, reservations] = await Promise.all([loadCustomers(), loadPartners(), loadCars(), loadReservations()]);
    const stats = reservationStats(reservations);
    const carViews = cars.map((c) => toCarView(c, stats));

    const activity: AdminActivity[] = [
      ...customers.map((u): AdminActivity => ({ id: `customer-${u.id}`, type: "customer_registered", name: u.name, detail: u.email, occurredAt: u.createdAt, status: u.status, href: `/admin/customers/${u.id}` })),
      ...partners.map((p): AdminActivity => ({ id: `partner-${p.id}`, type: "partner_registered", name: orEmpty(p.companyName) || orEmpty(p.name), detail: orEmpty(p.email), occurredAt: p.createdAt, status: p.status, href: `/admin/partners/${p.id}` })),
      ...cars.map((c): AdminActivity => ({ id: `car-${c.id}`, type: "car_added", name: `${c.make} ${c.model}`, detail: orEmpty(c.partnerCompanyName), occurredAt: c.createdAt, status: c.approvalStatus, href: `/admin/cars/${c.id}` })),
      ...reservations.map((r): AdminActivity => ({ id: `reservation-${r.id}`, type: "reservation_created", name: carNameOf(r) || `Reservation ${r.id}`, detail: orEmpty(r.customerName), occurredAt: r.createdAt, status: r.status, href: `/admin/reservations/${r.id}` })),
    ]
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, ACTIVITY_LIMIT);

    return {
      stats: {
        totalCustomers: customers.length,
        totalPartners: partners.length,
        totalCars: cars.length,
        availableCars: carViews.filter((c) => c.approvalStatus === "approved" && c.status === "available").length,
        bookedCars: carViews.filter((c) => c.status === "booked").length,
        totalReservations: reservations.length,
        pendingReservations: reservations.filter((r) => r.status === "pending").length,
        confirmedReservations: reservations.filter((r) => r.status === "confirmed").length,
        completedReservations: reservations.filter((r) => r.status === "completed").length,
        cancelledReservations: reservations.filter((r) => r.status === "cancelled").length,
        rejectedReservations: reservations.filter((r) => r.status === "rejected").length,
        advanceReservations: reservations.filter((r) => r.bookingType === "advance").length,
        upcomingAdvanceReservations: reservations.filter((r) => r.bookingType === "advance" && (r.status === "pending" || r.status === "confirmed") && toReservation(r).pickupDate > nowWall()).length,
      },
      attention: {
        pendingPartners: partners.filter((p) => p.status === "pending").length,
        pendingCars: cars.filter((c) => c.approvalStatus === "pending").length,
        inactiveCustomers: customers.filter((u) => u.status === "suspended").length,
      },
      activity,
    };
  },
};

// --------------------------------------------------------------------- cars

function carId(id: string): number {
  const n = Number(id);
  if (!Number.isInteger(n)) throw new ServiceError("not_found", "We could not find that car.");
  return n;
}

/** Re-reads a car after an approval step so the row carries its real booking counts. */
async function viewAfter(updated: ApiCar): Promise<AdminCarView> {
  return toCarView(updated, reservationStats(await loadReservations()));
}

export const apiAdminCars: AdminCarRepository = {
  async getCars() {
    const [cars, reservations] = await Promise.all([loadCars(), loadReservations()]);
    const stats = reservationStats(reservations);
    return cars.map((c) => toCarView(c, stats));
  },

  async getCarById(id) {
    return notFoundToNull(async (): Promise<AdminCarDetail | null> => {
      const [cars, partners, reservations] = await Promise.all([loadCars(), loadPartners(), loadReservations()]);
      const car = cars.find((c) => idOf(c.id) === id);
      if (!car) return null;
      const stats = reservationStats(reservations);
      const profile = partners.find((p) => idOf(p.id) === idOf(car.partnerId));
      const partner: AdminPartner = profile
        ? toPartner(profile)
        : { id: idOf(car.partnerId), name: "", companyName: orEmpty(car.partnerCompanyName), email: "", phone: "", status: "active", createdAt: car.createdAt };
      return {
        ...toCarView(car, stats),
        images: car.images ?? [],
        seats: car.seats,
        doors: car.doors,
        transmission: car.transmission,
        fuelType: car.fuelType,
        description: orEmpty(car.description),
        features: car.features ?? [],
        partner,
        reservations: reservations.filter((r) => idOf(r.carId) === id).map(toReservationView),
      };
    });
  },

  async getCarLocations(): Promise<AdminLocation[]> {
    const cars = await loadCars();
    return locationsFromCars(cars).map((l) => ({ id: l.id, name: l.name }));
  },

  async updateCar() {
    return unavailable("Editing a car");
  },

  async updateCarStatus(id, status: Exclude<CarApprovalStatus, "pending">) {
    if (status === "approved") return this.approveCar(id);
    if (status === "rejected") return this.rejectCar(id);
    return this.suspendCar(id);
  },

  async approveCar(id) {
    return viewAfter(await guard(() => adminService.approveCar(carId(id)), "conflict"));
  },

  async rejectCar(id) {
    return viewAfter(await guard(() => adminService.rejectCar(carId(id)), "conflict"));
  },

  async suspendCar(id) {
    return viewAfter(await guard(() => adminService.suspendCar(carId(id)), "conflict"));
  },

  /** The API has no separate activate call: approving a suspended car puts it back on the platform. The server decides if that is allowed. */
  async activateCar(id) {
    return this.approveCar(id);
  },

  async deleteCar() {
    return unavailable("Deleting a car");
  },
};

// ------------------------------------------------------------- reservations

const PARTNER_STATUSES: readonly PartnerStatus[] = ["active", "pending", "suspended"];
const CAR_APPROVALS: readonly CarApprovalStatus[] = ["pending", "approved", "rejected", "suspended"];
const orUndefined = <T,>(v: T | null | undefined): T | undefined => (v === null || v === undefined ? undefined : v);

/**
 * Everything the detail page needs comes from the one reservation response: the server joins the customer, partner and
 * car to it, so no other list is downloaded. Fields an older server does not send stay undefined and the page hides them.
 */
function toReservationDetail(r: ApiReservation): AdminReservationDetail {
  const view = toReservationView(r);
  const days = r.rentalDays ?? rentalDays(view.pickupDate, view.returnDate);
  const carId = idOf(r.carId);
  const partnerStatus = PARTNER_STATUSES.find((p) => p === r.partnerStatus);
  const approval = CAR_APPROVALS.find((a) => a === r.carApprovalStatus);
  return {
    ...view,
    customer: { id: view.customerId, name: orEmpty(r.customerName), email: orEmpty(r.customerEmail), phone: orEmpty(r.customerPhone), verificationStatus: r.customerVerificationStatus },
    partner: { id: view.partnerId, name: orEmpty(r.partnerName), companyName: orEmpty(r.partnerCompanyName), email: orEmpty(r.partnerEmail), phone: orEmpty(r.partnerPhone), status: partnerStatus },
    car: {
      id: carId,
      make: orEmpty(r.carMake),
      model: orEmpty(r.carModel),
      year: r.carYear ?? 0,
      bodyType: bodyTypeFromApi(orEmpty(r.carType)),
      paint: paintFor(carId),
      imageSrc: r.carImage || undefined,
      seats: orUndefined(r.carSeats),
      transmission: orUndefined(r.carTransmission),
      fuelType: orUndefined(r.carFuelType),
      status: orUndefined(r.carStatus),
      approvalStatus: approval,
    },
    carLocationName: orEmpty(r.carLocation ?? r.pickupLocation),
    days,
    pricing: {
      dailyPrice: r.dailyPrice,
      days,
      subtotal: orUndefined(r.subtotalAmount),
      serviceFee: orUndefined(r.serviceFeeAmount),
      tax: orUndefined(r.taxAmount),
      total: r.totalPrice,
      commissionPercent: orUndefined(r.commissionPercent),
      commissionAmount: orUndefined(r.commissionAmount),
    },
    // Display only: the server says "not_connected" until a payments module exists. If an older server sends no block,
    // the amounts stored on the booking are shown with the same status.
    payment: r.payment ?? {
      status: "not_connected",
      method: null,
      currency: null,
      message: "Online payments are not connected yet. These are the amounts recorded when the booking was made.",
      amounts: {
        dailyPrice: r.dailyPrice,
        rentalDays: days,
        subtotal: r.subtotalAmount ?? null,
        serviceFee: r.serviceFeeAmount ?? null,
        tax: r.taxAmount ?? null,
        total: r.totalPrice,
        commissionPercent: r.commissionPercent ?? null,
        commissionAmount: r.commissionAmount ?? null,
      },
      records: [],
    },
    history: mapHistory(r.history) ?? [],
  };
}

export const apiAdminReservations: AdminReservationRepository = {
  async listReservations(query) {
    const { reservations, meta } = await guard(() =>
      adminService.getReservations({
        page: query.page,
        limit: query.limit,
        search: query.search?.trim() || undefined,
        status: query.status && query.status !== "all" ? query.status : undefined,
        bookingType: query.bookingType && query.bookingType !== "all" ? query.bookingType : undefined,
      }),
    );
    return {
      rows: reservations.map(toReservationView),
      page: meta?.page ?? query.page,
      totalPages: Math.max(1, meta?.totalPages ?? 1),
      total: meta?.total ?? reservations.length,
    };
  },

  async getReservationStats() {
    const s = await guard(() => adminService.getReservationStats());
    return {
      total: s.total,
      pending: s.pending,
      confirmed: s.confirmed,
      completed: s.completed,
      cancelled: s.cancelled,
      rejected: s.rejected,
      advance: s.advance,
      upcomingAdvance: s.upcomingAdvance,
    };
  },

  async getReservationById(id) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric)) return null;
    try {
      return toReservationDetail(await guard(() => adminService.getReservation(numeric)));
    } catch (e) {
      if (isServiceError(e) && e.code === "not_found") return null;
      throw e;
    }
  },

  async setReservationStatus(id, status, reason) {
    const numeric = Number(id);
    if (!Number.isInteger(numeric)) throw new ServiceError("not_found", "We could not find that reservation.");
    // Approve, reject and cancel have their own endpoints; completing uses the general status endpoint. The server checks
    // the admin role, the transition and the reason, and its 409 / 422 messages are shown as they are. The response is the
    // booking as stored, so no second request is needed.
    const call = () => {
      switch (status) {
        case "confirmed":
          return adminService.approveReservation(numeric, reason);
        case "rejected":
          return adminService.rejectReservation(numeric, reason ?? "");
        case "cancelled":
          return adminService.cancelReservation(numeric, reason ?? "");
        default:
          return adminService.setReservationStatus(numeric, status, reason);
      }
    };
    return toReservationDetail(await guard(call, "conflict"));
  },
};

// ----------------------------------------------------------------- settings

const toProfile = (a: AdminAccount): AdminProfile => ({ id: idOf(a.id), name: a.name, email: a.email, phone: orEmpty(a.phone) });

/**
 * Validation problems (422) keep every message (ServiceError.details). A 503 keeps the server's own sentence, because for
 * settings it means "the database has not been migrated yet" and the admin needs to read that.
 */
async function settingsGuard<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (e) {
    if (e instanceof ApiError && e.status === 503) throw new ServiceError("network", e.message);
    throw toServiceError(e, "invalid_input");
  }
}

export const apiAdminSettings: AdminSettingsRepository = {
  getSettings: () => settingsGuard(() => adminService.getSettings()),
  updateSettings: (patch) => settingsGuard(() => adminService.updateSettings(patch)),
  uploadLogo: (file, onProgress) => settingsGuard(() => adminService.uploadLogo(file, onProgress)),
  removeLogo: () => settingsGuard(() => adminService.removeLogo()),
  async getProfile() {
    return toProfile(await settingsGuard(() => adminService.getProfile()));
  },
  async updateProfile(changes) {
    return toProfile(await settingsGuard(() => adminService.updateProfile(changes)));
  },
  changePassword: (input) => settingsGuard(() => adminService.changePassword(input)),
};

// ------------------------------------------------------------------------------------------------ payments

/** Never read more than this many payments for one screen, whatever the server says. */
const MAX_PAYMENT_PAGES = 20;

/** Keeps the API's own wording for 502 and 503: "the result is not known yet" matters when money may have moved. */
async function paymentsGuard<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ApiError && (e.status === 502 || e.status === 503)) throw new ServiceError(e.status === 502 ? "network" : "unavailable", e.message);
    throw toServiceError(e);
  }
}

export const apiAdminPayments: AdminPaymentRepository = {
  listPayments: (query) => paymentsGuard(() => adminPaymentsService.list(query)),

  async listAllPayments(query) {
    return paymentsGuard(async () => {
      const payments: AdminPayment[] = [];
      let total = 0;
      for (let page = 1; page <= MAX_PAYMENT_PAGES; page++) {
        const res = await adminPaymentsService.list({ ...query, page, limit: PAGE_LIMIT });
        payments.push(...res.payments);
        total = res.total;
        if (page >= res.totalPages || res.payments.length === 0) break;
      }
      return { payments, total, truncated: payments.length < total };
    });
  },

  getPayment: (id) =>
    paymentsGuard(async () => {
      try {
        return await adminPaymentsService.get(id);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    }),

  async getPaymentStats() {
    return paymentsGuard(async () => {
      const count = async (status?: AdminPaymentQuery["status"]) => (await adminPaymentsService.list({ status, limit: 1 })).total;
      const [total, successful, failed, pending, cancelled, refunded, partiallyRefunded, captured, earnings] = await Promise.all([
        count(),
        count("successful"),
        count("failed"),
        count("pending"),
        count("cancelled"),
        count("refunded"),
        count("partially_refunded"),
        apiAdminPayments.listAllPayments({ status: "successful" }),
        adminPaymentsService.earnings(),
      ]);
      return {
        counts: { total, successful, failed, pending, cancelled, refunded, partiallyRefunded },
        money: buildMoneyRows(captured.payments, earnings),
        moneyIncomplete: captured.truncated,
      };
    });
  },

  refundPayment: (paymentId, request, idempotencyKey) => paymentsGuard(() => adminPaymentsService.refund(paymentId, request, idempotencyKey)),
  listRefunds: (query) => paymentsGuard(() => adminPaymentsService.listRefunds(query)),
  verifyRefund: (id) => paymentsGuard(() => adminPaymentsService.verifyRefund(id)),
  getPartnerPaypal: (partnerId) => paymentsGuard(() => adminPaymentsService.getSeller(partnerId)),
  createPartnerPaypalLink: (partnerId) => paymentsGuard(() => adminPaymentsService.sellerLink(partnerId)),
  verifyPartnerPaypal: (partnerId, merchantId) => paymentsGuard(() => adminPaymentsService.sellerVerify(partnerId, merchantId)),
};
