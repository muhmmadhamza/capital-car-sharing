"use client";

import { EmptyBlock, ErrorBlock } from "@/components/customer/States";
import { formatAmount } from "@/features/payments/status";
import { usePartnerEarningsTotals } from "@/hooks/usePartnerData";
import type { EarningsTotals } from "@/types/payment";
import { StatCard } from "./parts";

function Cards({ totals }: { totals: EarningsTotals | undefined }) {
  const money = (value: number | undefined) => (value === undefined ? undefined : formatAmount(value, totals?.currency));
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard label="Total earnings" value={money(totals?.net)} hint="your share, after commission and refunds" tone="bg-navy-900" />
      <StatCard label="Pending earnings" value={money(totals?.netOpenBookings)} hint="bookings not marked completed" tone="bg-gold-500" />
      <StatCard label="Available earnings" value={money(totals?.netCompletedBookings)} hint="completed bookings" tone="bg-[#1E6B45]" />
      <StatCard label="Platform commission" value={money(totals?.commission)} hint="after refunds" tone="bg-navy-700" />
    </div>
  );
}

/** The server's ledger totals, used on the dashboard and the Earnings page. */
export function EarningsSummary() {
  const { data, loading, error, reload } = usePartnerEarningsTotals();

  if (error) return <ErrorBlock message={error} onRetry={reload} />;
  if (loading) return <Cards totals={undefined} />;
  if (!data?.length) return <EmptyBlock title="No earnings yet" text="Your earnings appear here after a customer pays for one of your bookings." />;
  return (
    <div className="space-y-4">
      {data.map((totals) => (
        <div key={totals.currency}>
          <Cards totals={totals} />
          <p className="mt-2 text-xs text-muted">
            Customer payments after refunds: <span className="font-semibold text-navy-900">{formatAmount(totals.gross, totals.currency)}</span>
          </p>
        </div>
      ))}
    </div>
  );
}
