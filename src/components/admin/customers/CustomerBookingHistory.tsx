"use client";

import { useState } from "react";
import { SelectField } from "@/components/ui/FormControls";
import { PAGE_SIZE } from "@/features/admin/filters";
import { RESERVATION_LABELS } from "@/features/admin/status";
import { useAsync } from "@/hooks/useAsync";
import { getCustomerBookings } from "@/services/admin/customer.service";
import type { ReservationStatus } from "@/types/reservation";
import { ReservationsList } from "../ReservationsList";
import { EmptyState, ErrorState, LoadingRows, Pagination, panel } from "../ui";

/** The customer's bookings, filtered and paged by the server. Loads on its own so a failure here leaves the profile usable. */
export function CustomerBookingHistory({ customerId, total }: { customerId: string; total: number }) {
  const [status, setStatus] = useState<ReservationStatus | "all">("all");
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => getCustomerBookings(customerId, { page, limit: PAGE_SIZE, status }), [customerId, page, status]);

  return (
    <section id="reservations" aria-labelledby="reservations-heading" className={`${panel} mt-6 scroll-mt-24`}>
      <div className="flex flex-col gap-3 border-b border-navy-900/10 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div>
          <h2 id="reservations-heading" className="text-lg font-semibold text-navy-900">
            Booking history
          </h2>
          <p className="mt-0.5 text-sm text-muted">{total} in total, newest first</p>
        </div>
        <SelectField
          label="Booking status"
          className="sm:w-52"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as ReservationStatus | "all");
            setPage(1);
          }}
        >
          <option value="all">All bookings</option>
          {(Object.keys(RESERVATION_LABELS) as ReservationStatus[]).map((s) => (
            <option key={s} value={s}>
              {RESERVATION_LABELS[s]}
            </option>
          ))}
        </SelectField>
      </div>

      {loading && !data ? (
        <div className="p-4 sm:p-5">
          <LoadingRows label="Loading bookings" rows={3} />
        </div>
      ) : error ? (
        <div className="p-4 sm:p-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : !data || (data.rows.length === 0 && status !== "all") ? (
        <EmptyState title="No bookings with this status" text="Choose another status to see the rest of the history." />
      ) : (
        <div aria-busy={loading} className={loading ? "opacity-60" : undefined}>
          <ReservationsList reservations={data.rows} show="partner" />
          <Pagination page={data.page} pageCount={data.totalPages} total={data.total} pageSize={PAGE_SIZE} onPage={setPage} />
        </div>
      )}
    </section>
  );
}
