"use client";

import Link from "next/link";
import { useState } from "react";
import { formatAmount, METHOD_LABELS, paymentState, PURPOSE_LABELS } from "@/features/payments/status";
import { formatIsoDate } from "@/lib/date";
import { errorMessage } from "@/services/errors";
import { payments } from "@/services/payments";
import type { Payment, Refund } from "@/types/payment";
import { PaymentStateBadge } from "./PaymentBadges";

const REFUND_LABELS: Record<Refund["status"], string> = { pending: "Refund pending", successful: "Refunded", failed: "Refund failed" };

function Refunds({ paymentId }: { paymentId: number }) {
  const [refunds, setRefunds] = useState<Refund[]>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    setError(undefined);
    try {
      setRefunds((await payments.get(paymentId)).refunds);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  }

  if (!refunds) {
    return (
      <div className="mt-2">
        <button type="button" onClick={load} disabled={loading} className="text-xs font-semibold text-navy-900 underline underline-offset-2 hover:text-gold-700 disabled:opacity-60">
          {loading ? "Loading refunds…" : "Show refund details"}
        </button>
        {error ? <p role="alert" className="mt-1 text-xs text-[#8E1D17]">{error}</p> : null}
      </div>
    );
  }
  if (!refunds.length) return <p className="mt-2 text-xs text-muted">No refund details are available.</p>;
  return (
    <ul className="mt-2 space-y-1.5 rounded-lg bg-navy-900/[0.04] p-3 text-xs">
      {refunds.map((f) => (
        <li key={f.reference} className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-navy-900">
          <span>
            {REFUND_LABELS[f.status]} · {formatIsoDate(f.completedAt ?? f.createdAt)}
            {f.reason ? <span className="text-muted"> · {f.reason}</span> : null}
          </span>
          <span className="font-semibold">{formatAmount(f.amount, f.currency)}</span>
        </li>
      ))}
    </ul>
  );
}

/** Transaction rows, used on a booking and on the Payments page. */
export function PaymentHistoryList({ items, showBooking = false }: { items: Payment[]; showBooking?: boolean }) {
  return (
    <ul className="divide-y divide-navy-900/10">
      {items.map((p) => (
        <li key={p.id} className="py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-navy-900">
                {PURPOSE_LABELS[p.purpose]} · {METHOD_LABELS[p.method]}
              </p>
              <p className="mt-0.5 break-all text-xs text-muted">
                {formatIsoDate(p.paidAt ?? p.createdAt)} · <span className="font-mono">{p.reference}</span>
              </p>
              {showBooking ? (
                <Link href={`/customer/reservations/${p.reservationId}`} className="mt-1 inline-block text-xs font-semibold text-navy-900 underline underline-offset-2 hover:text-gold-700">
                  Booking {p.bookingReference ?? `#${p.reservationId}`}
                </Link>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="font-display text-base font-semibold text-navy-900">{formatAmount(p.amount, p.currency)}</span>
              <PaymentStateBadge state={paymentState(p)} />
              {p.refundedAmount > 0 ? <span className="text-xs text-muted">{formatAmount(p.refundedAmount, p.currency)} returned</span> : null}
            </div>
          </div>
          {p.refundStatus !== "none" ? <Refunds paymentId={p.id} /> : null}
        </li>
      ))}
    </ul>
  );
}
