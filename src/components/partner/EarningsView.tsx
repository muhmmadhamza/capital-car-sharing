"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusBadge } from "@/components/customer/StatusBadge";
import { EmptyBlock, ErrorBlock, LoadingBlock, PageHeader, panel } from "@/components/customer/States";
import { Button } from "@/components/ui/Button";
import { formatAmount } from "@/features/payments/status";
import { usePartnerBookingEarnings } from "@/hooks/usePartnerData";
import { formatDate } from "@/lib/date";
import { cn } from "@/lib/utils";
import { EarningsSummary } from "./EarningsSummary";

export function EarningsView() {
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = usePartnerBookingEarnings(page);
  const pages = data?.meta?.totalPages ?? 1;

  return (
    <div>
      <PageHeader
        title="Earnings"
        description="Your share of each customer payment goes to your connected PayPal account when the customer pays. PayPal's own processing fees and holds are not included in these figures."
      />
      <EarningsSummary />

      <h2 className="mb-3 mt-8 text-lg font-semibold text-navy-900">Earnings by booking</h2>
      {error ? (
        <ErrorBlock message={error} onRetry={reload} />
      ) : loading ? (
        <LoadingBlock label="Loading booking earnings" rows={2} />
      ) : !data?.bookings.length ? (
        <EmptyBlock title="No paid bookings yet" text="Each booking with a payment is listed here with its commission and your share." />
      ) : (
        <ul className="space-y-4">
          {data.bookings.map((b) => (
            <li key={b.reservationId} className={cn(panel, "p-5")}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link href={`/partner/reservations/${b.reservationId}`} className="font-semibold text-navy-900 underline-offset-2 hover:text-gold-700 hover:underline">
                    {b.carMake} {b.carModel}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted">
                    <span className="font-mono">{b.bookingReference}</span> · {formatDate(b.pickupDate)} – {formatDate(b.returnDate)}
                  </p>
                </div>
                <StatusBadge status={b.bookingStatus} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-5">
                {(
                  [
                    ["Booking total", b.totalPrice],
                    ["Paid", b.paid],
                    ["Refunded", b.refunded],
                    [b.commissionPercent ? `Commission (${b.commissionPercent}%)` : "Commission", b.commission],
                    ["Your earnings", b.partnerEarnings],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs font-medium text-muted">{label}</dt>
                    <dd className="font-semibold text-navy-900">{formatAmount(value, b.currency)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 ? (
        <nav aria-label="Earnings pages" className="mt-4 flex items-center justify-between gap-3">
          <Button variant="outline-navy" onClick={() => setPage(page - 1)} disabled={page <= 1}>
            Previous
          </Button>
          <span className="text-sm text-muted">
            Page {page} of {pages}
          </span>
          <Button variant="outline-navy" onClick={() => setPage(page + 1)} disabled={page >= pages}>
            Next
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
