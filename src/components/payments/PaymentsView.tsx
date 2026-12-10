"use client";

import { useState } from "react";
import { EmptyBlock, ErrorBlock, LoadingBlock, PageHeader, panel } from "@/components/customer/States";
import { Button } from "@/components/ui/Button";
import { PAYMENT_STATE_LABELS, type PaymentDisplayState } from "@/features/payments/status";
import { useAsync } from "@/hooks/useAsync";
import { payments } from "@/services/payments";
import { PaymentHistoryList } from "./PaymentHistoryList";

export function PaymentsView() {
  const [status, setStatus] = useState<PaymentDisplayState | "">("");
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => payments.list({ status: status || undefined, page, limit: 10 }), [status, page]);
  const pages = data?.meta?.totalPages ?? 1;

  return (
    <div>
      <PageHeader title="Payments" description="Every payment and refund on your bookings. Open a booking to pay or to finish a pending payment." />

      <label className="mb-4 flex items-center gap-2 text-sm font-medium text-navy-900">
        Status
        <select
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as PaymentDisplayState | "");
            setPage(1);
          }}
          className="h-11 rounded-lg border border-navy-900/20 bg-white px-3 text-sm"
        >
          <option value="">All</option>
          {Object.entries(PAYMENT_STATE_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      {error ? (
        <ErrorBlock message={error} onRetry={reload} />
      ) : loading ? (
        <LoadingBlock label="Loading payments" rows={2} />
      ) : !data?.payments.length ? (
        <EmptyBlock
          title={status ? "No payments with this status" : "No payments yet"}
          text="Once a booking is confirmed you can pay for it, and the transaction appears here."
          action={<Button href="/customer/reservations">My reservations</Button>}
        />
      ) : (
        <>
          <div className={`${panel} p-5 sm:p-6`}>
            <PaymentHistoryList items={data.payments} showBooking />
          </div>
          {pages > 1 ? (
            <nav aria-label="Payment pages" className="mt-4 flex items-center justify-between gap-3">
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
        </>
      )}
    </div>
  );
}
