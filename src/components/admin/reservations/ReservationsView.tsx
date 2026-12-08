"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AdvanceBadge } from "@/components/customer/AdvanceBadge";
import { CalendarIcon, ClockIcon, XCircleIcon } from "@/components/ui/Icons";
import { PAGE_SIZE } from "@/features/admin/filters";
import { RESERVATION_LABELS, reservationTone } from "@/features/admin/status";
import { useAsync } from "@/hooks/useAsync";
import { formatDateTime, rentalDays } from "@/lib/date";
import { formatPrice } from "@/lib/utils";
import { getReservationStats, listReservations } from "@/services/admin/reservation.service";
import type { AdminReservationView } from "@/types/admin";
import type { BookingType } from "@/types/booking";
import type { ReservationStatus } from "@/types/reservation";
import { CheckCircleIcon } from "../AdminIcons";
import { ClearFiltersButton, FilterSelect, SearchInput, type FilterOption } from "../controls";
import { EmptyState, ErrorState, LoadingRows, Meta, PageHeader, Pagination, RowActions, StatCard, StatusPill, panel } from "../ui";

const STATUSES: ReservationStatus[] = ["pending", "confirmed", "completed", "cancelled", "rejected"];
const isStatus = (v: string | null): v is ReservationStatus => STATUSES.some((s) => s === v);
const TYPE_OPTIONS: FilterOption[] = [{ value: "advance", label: "Advance" }, { value: "standard", label: "Standard" }];
const STATUS_OPTIONS: FilterOption[] = STATUSES.map((s) => ({ value: s, label: RESERVATION_LABELS[s] }));

/** Wait this long after the last keystroke before asking the server. */
const SEARCH_DELAY_MS = 300;

const th = "whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-navy-700";
const td = "px-4 py-3.5 align-middle text-sm text-navy-900";

const durationLabel = (r: AdminReservationView) => {
  const days = rentalDays(r.pickupDate, r.returnDate);
  return `${days} day${days === 1 ? "" : "s"}`;
};

/**
 * The admin reservation list. Search, the status and booking-type filters and paging all run on the server
 * (GET /admin/reservations), so it stays correct however many bookings exist. The summary cards come from
 * GET /admin/reservations/stats and count every booking, not just the page on screen.
 */
export function ReservationsView() {
  const params = useSearchParams();
  const initialStatus = params.get("status");

  const [query, setQuery] = useState("");
  const [search, setSearch] = useState(""); // `query` after the typing pause: what the server is asked for
  const [status, setStatus] = useState<ReservationStatus | "all">(isStatus(initialStatus) ? initialStatus : "all");
  const [bookingType, setBookingType] = useState<BookingType | "all">(params.get("type") === "advance" ? "advance" : "all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const next = query.trim();
    const t = setTimeout(() => {
      setSearch(next);
      setPage(1);
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(t);
  }, [query]);

  const { data, loading, error, reload } = useAsync(
    () => listReservations({ page, limit: PAGE_SIZE, search, status, bookingType }),
    [page, search, status, bookingType],
  );
  const { data: stats } = useAsync(getReservationStats, []);

  const rows = data?.rows ?? [];

  // The list can get shorter while it is open (a booking removed elsewhere): never sit on a page that no longer exists.
  useEffect(() => {
    if (data && data.rows.length === 0 && data.total > 0 && page > data.totalPages) setPage(data.totalPages);
  }, [data, page]);
  const filtering = query.trim() !== "" || status !== "all" || bookingType !== "all";
  const clear = () => {
    setQuery("");
    setSearch("");
    setStatus("all");
    setBookingType("all");
    setPage(1);
  };

  return (
    <>
      <PageHeader title="Reservations" description="Every booking across customers and partners. Open one to see who rented what, and when." />

      {stats ? (
        <section aria-label="Reservation summary" className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-6">
          <StatCard label="Advance ahead" value={stats.upcomingAdvance} icon={ClockIcon} />
          <StatCard label="Pending" value={stats.pending} icon={ClockIcon} />
          <StatCard label="Confirmed" value={stats.confirmed} icon={CalendarIcon} />
          <StatCard label="Completed" value={stats.completed} icon={CheckCircleIcon} />
          <StatCard label="Cancelled" value={stats.cancelled} icon={XCircleIcon} />
          <StatCard label="Rejected" value={stats.rejected} icon={XCircleIcon} />
        </section>
      ) : null}

      <section className={panel} aria-label="Reservation list">
        <div className="grid gap-3 border-b border-navy-900/10 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
          <div className="sm:col-span-2 xl:col-span-2">
            <SearchInput value={query} placeholder="Booking ID, reference, customer, car, partner or pickup location" onChange={setQuery} />
          </div>
          <FilterSelect
            label="Status"
            value={status}
            allLabel="All statuses"
            options={STATUS_OPTIONS}
            onChange={(v) => {
              setStatus(isStatus(v) ? v : "all");
              setPage(1);
            }}
          />
          <FilterSelect
            label="Booking type"
            value={bookingType}
            allLabel="All types"
            options={TYPE_OPTIONS}
            onChange={(v) => {
              setBookingType(v === "advance" || v === "standard" ? v : "all");
              setPage(1);
            }}
          />
          {filtering ? (
            <div className="flex items-end sm:col-span-2 xl:col-span-4">
              <ClearFiltersButton onClick={clear} />
            </div>
          ) : null}
        </div>

        {loading && !data ? (
          <div className="p-4 sm:p-5">
            <LoadingRows label="Loading reservations" />
          </div>
        ) : error && !data ? (
          <div className="p-4 sm:p-5">
            <ErrorState message={error} onRetry={reload} />
          </div>
        ) : rows.length === 0 ? (
          error ? (
            <div className="p-4 sm:p-5">
              <ErrorState message={error} onRetry={reload} />
            </div>
          ) : (
            <EmptyState
              title={filtering ? "No reservations match your filters" : "No reservations yet"}
              text={filtering ? "Try a different search, or clear the filters to see every reservation." : "Reservations appear here as soon as customers book a car."}
              action={filtering ? <ClearFiltersButton onClick={clear} /> : undefined}
            />
          )
        ) : (
          <div aria-busy={loading} className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            {error ? (
              <div className="p-4 sm:p-5">
                <ErrorState message={error} onRetry={reload} />
              </div>
            ) : null}
            <p className="sr-only" role="status" aria-live="polite">
              {data?.total ?? rows.length} reservation{(data?.total ?? rows.length) === 1 ? "" : "s"} found
            </p>

            {/* Wide screens: table */}
            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full min-w-[78rem]">
                <caption className="sr-only">Reservations</caption>
                <thead className="bg-navy-900/[0.03]">
                  <tr>
                    <th scope="col" className={th}>Booking ID</th>
                    <th scope="col" className={th}>Customer</th>
                    <th scope="col" className={th}>Partner</th>
                    <th scope="col" className={th}>Car</th>
                    <th scope="col" className={th}>Pickup location</th>
                    <th scope="col" className={th}>Start</th>
                    <th scope="col" className={th}>End</th>
                    <th scope="col" className={th}>Duration</th>
                    <th scope="col" className={th}>Daily price</th>
                    <th scope="col" className={th}>Amount</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-900/10">
                  {rows.map((r) => (
                    <tr key={r.id} className="hover:bg-navy-900/[0.02]">
                      <td className={`${td} whitespace-nowrap`}>
                        <Link href={`/admin/reservations/${r.id}`} className="font-mono text-xs font-semibold hover:text-gold-700">{r.bookingReference ?? r.id}</Link>
                        <p className="text-xs text-muted">ID #{r.id}</p>
                      </td>
                      <td className={td}>
                        <Link href={`/admin/customers/${r.customerId}`} className="block max-w-[9rem] truncate font-medium hover:text-gold-700" title={r.customerName}>{r.customerName}</Link>
                      </td>
                      <td className={td}>
                        <Link href={`/admin/partners/${r.partnerId}`} className="block max-w-[10rem] truncate hover:text-gold-700" title={r.partnerName}>{r.partnerName || "—"}</Link>
                      </td>
                      <td className={td}>
                        <Link href={`/admin/cars/${r.carId}`} className="block max-w-[11rem] truncate hover:text-gold-700" title={r.carName}>{r.carName}</Link>
                      </td>
                      <td className={td}><span className="block max-w-[9rem] truncate" title={r.pickupLocation}>{r.pickupLocation}</span></td>
                      <td className={`${td} whitespace-nowrap`}>{formatDateTime(r.pickupDate)}</td>
                      <td className={`${td} whitespace-nowrap`}>{formatDateTime(r.returnDate)}</td>
                      <td className={`${td} whitespace-nowrap`}>{durationLabel(r)}</td>
                      <td className={`${td} whitespace-nowrap`}>{formatPrice(r.dailyPrice)}</td>
                      <td className={`${td} whitespace-nowrap font-semibold`}>{formatPrice(r.totalPrice)}</td>
                      <td className={td}>
                        <div className="flex flex-col items-start gap-1.5">
                          <StatusPill tone={reservationTone(r.status)}>{RESERVATION_LABELS[r.status]}</StatusPill>
                          <AdvanceBadge bookingType={r.bookingType} />
                        </div>
                      </td>
                      <td className={`${td} text-right`}>
                        <div className="flex justify-end">
                          <Link
                            href={`/admin/reservations/${r.id}`}
                            aria-label={`View reservation ${r.id}`}
                            className="inline-flex h-10 items-center justify-center rounded-lg border border-navy-900/25 px-3.5 text-sm font-semibold text-navy-900 transition-colors hover:border-navy-900 hover:bg-navy-900/5"
                          >
                            View
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Narrower screens: stacked cards */}
            <ul className="divide-y divide-navy-900/10 xl:hidden">
              {rows.map((r) => (
                <li key={r.id} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/admin/reservations/${r.id}`} className="block truncate font-semibold text-navy-900 hover:text-gold-700">{r.carName}</Link>
                      <p className="font-mono text-xs text-muted">{r.bookingReference ?? r.id} · ID #{r.id}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <StatusPill tone={reservationTone(r.status)}>{RESERVATION_LABELS[r.status]}</StatusPill>
                      <AdvanceBadge bookingType={r.bookingType} />
                    </div>
                  </div>
                  <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                    <Meta label="Customer" value={<Link href={`/admin/customers/${r.customerId}`} className="hover:text-gold-700">{r.customerName}</Link>} />
                    <Meta label="Partner" value={<Link href={`/admin/partners/${r.partnerId}`} className="hover:text-gold-700">{r.partnerName || "—"}</Link>} />
                    <Meta label="Pickup location" value={r.pickupLocation} />
                    <Meta label="Start" value={formatDateTime(r.pickupDate)} />
                    <Meta label="End" value={formatDateTime(r.returnDate)} />
                    <Meta label="Duration" value={durationLabel(r)} />
                    <Meta label="Daily price" value={formatPrice(r.dailyPrice)} />
                    <Meta label="Amount" value={formatPrice(r.totalPrice)} />
                  </dl>
                  <div className="mt-4 flex">
                    <RowActions name={r.id} primary={{ label: "View", href: `/admin/reservations/${r.id}` }} actions={[{ label: "View customer", href: `/admin/customers/${r.customerId}` }, { label: "View partner", href: `/admin/partners/${r.partnerId}` }, { label: "View car", href: `/admin/cars/${r.carId}` }]} />
                  </div>
                </li>
              ))}
            </ul>

            <Pagination page={data?.page ?? page} pageCount={data?.totalPages ?? 1} total={data?.total ?? rows.length} pageSize={PAGE_SIZE} onPage={setPage} />
          </div>
        )}
      </section>
    </>
  );
}
