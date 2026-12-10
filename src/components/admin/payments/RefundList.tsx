"use client";

import Link from "next/link";
import { useState } from "react";
import { formatIsoDateTime } from "@/features/admin/format";
import { REFUND_STATUS_LABELS, refundSourceLabel } from "@/features/admin/payments";
import type { Tone } from "@/features/admin/status";
import { formatAmount } from "@/features/payments/status";
import { errorMessage } from "@/services/errors";
import { verifyRefund } from "@/services/admin/payment.service";
import type { AdminRefund } from "@/types/payment";
import { StatusPill, useAdminToast } from "../ui";

const refundTone = (s: AdminRefund["status"]): Tone => (s === "successful" ? "success" : s === "pending" ? "gold" : "danger");

/**
 * A refund is shown exactly as the server recorded it. A pending one can be re-checked with PayPal; the answer replaces
 * the row. Nothing here decides that a refund went through: only the server's status does.
 */
export function RefundList({ refunds, showPayment, onChanged }: { refunds: AdminRefund[]; showPayment?: boolean; onChanged: () => void }) {
  const notify = useAdminToast();
  const [checking, setChecking] = useState<number>();

  async function check(r: AdminRefund) {
    setChecking(r.id);
    try {
      const updated = await verifyRefund(r.id);
      notify(updated.status === "pending" ? "PayPal has not finished this refund yet." : updated.status === "successful" ? "PayPal confirmed the refund." : "PayPal reports that the refund failed.", updated.status === "failed" ? "error" : "success");
      onChanged();
    } catch (e) {
      notify(errorMessage(e), "error");
    } finally {
      setChecking(undefined);
    }
  }

  return (
    <ul className="divide-y divide-navy-900/10">
      {refunds.map((r) => (
        <li key={r.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-navy-900">{r.reference}</span>
              <StatusPill tone={refundTone(r.status)}>{REFUND_STATUS_LABELS[r.status]}</StatusPill>
            </div>
            <p className="mt-1.5 text-sm text-navy-900">{r.reason ?? <span className="text-muted">No reason recorded</span>}</p>
            <p className="mt-1 text-xs text-muted">
              {refundSourceLabel(r.source)}
              {r.requestedBy?.name ? ` by ${r.requestedBy.name}` : ""} · started {formatIsoDateTime(r.createdAt)}
              {r.completedAt ? ` · completed ${formatIsoDateTime(r.completedAt)}` : ""}
            </p>
            {showPayment ? (
              <p className="mt-1 text-xs text-muted">
                Payment{" "}
                <Link href={`/admin/payments/${r.paymentId}`} className="font-mono font-semibold text-navy-900 hover:text-gold-700">{r.paymentReference}</Link>
                {r.bookingReference ? (
                  <>
                    {" · booking "}
                    <Link href={`/admin/reservations/${r.reservationId}`} className="font-mono font-semibold text-navy-900 hover:text-gold-700">{r.bookingReference}</Link>
                  </>
                ) : null}
              </p>
            ) : null}
            {r.status === "failed" && r.failureCode ? <p className="mt-1 text-xs font-medium text-[#8E1D17]">PayPal reason: {r.failureCode}</p> : null}
          </div>
          <div className="flex shrink-0 flex-row items-center justify-between gap-4 sm:flex-col sm:items-end">
            <p className="font-display text-lg font-semibold text-navy-900">{formatAmount(r.amount, r.currency)}</p>
            {r.status === "pending" ? (
              <button
                type="button"
                disabled={checking === r.id}
                onClick={() => check(r)}
                className="inline-flex h-10 items-center rounded-lg border border-navy-900/25 px-3.5 text-sm font-semibold text-navy-900 hover:border-navy-900 hover:bg-navy-900/5 disabled:opacity-60"
              >
                {checking === r.id ? "Checking…" : "Check with PayPal"}
              </button>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}
