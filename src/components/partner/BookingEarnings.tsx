"use client";

import { ErrorBlock, LoadingBlock } from "@/components/customer/States";
import { formatAmount } from "@/features/payments/status";
import { usePartnerEarningEntries } from "@/hooks/usePartnerData";
import { formatIsoDate } from "@/lib/date";
import type { EarningEntry } from "@/types/payment";

/** The ledger of one booking: each payment and refund, and what is left for the partner. */
export function BookingEarnings({ reservationId }: { reservationId: string }) {
  const { data, loading, error, reload } = usePartnerEarningEntries(reservationId);

  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  if (loading) return <LoadingBlock label="Loading earnings" rows={1} />;
  if (!data?.length) return <p className="text-sm text-muted">No payment has been received for this booking yet.</p>;

  // Cents, so adding refunds never leaves a rounding tail.
  const sum = (pick: (e: EarningEntry) => number) => data.reduce((n, e) => n + Math.round(pick(e) * 100), 0) / 100;

  return (
    <div>
      <ul className="divide-y divide-navy-900/10 text-sm">
        {data.map((e) => (
          <li key={e.id} className="flex items-baseline justify-between gap-3 py-2">
            <span className="text-navy-700">
              {e.entryType === "refund" ? "Refund" : "Payment"} · {formatIsoDate(e.createdAt)}
              <span className="block text-xs text-muted">
                {formatAmount(e.grossAmount)} less {formatAmount(e.commissionAmount)} commission
              </span>
            </span>
            <span className="font-medium text-navy-900">{formatAmount(e.partnerAmount)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-2 flex items-baseline justify-between gap-3 border-t border-navy-900/10 pt-3">
        <dt className="text-sm font-semibold text-navy-900">Your earnings</dt>
        <dd className="font-display text-lg font-semibold text-navy-900">{formatAmount(sum((e) => e.partnerAmount))}</dd>
      </dl>
    </div>
  );
}
