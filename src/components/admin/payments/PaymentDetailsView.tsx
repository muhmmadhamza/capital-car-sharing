"use client";

import Link from "next/link";
import { useState } from "react";
import { BookingPaymentBadge, PaymentStateBadge } from "@/components/payments/PaymentBadges";
import { Button } from "@/components/ui/Button";
import { AlertIcon, UserIcon } from "@/components/ui/Icons";
import { formatIsoDateTime } from "@/features/admin/format";
import { REFUND_BLOCK_TEXT, refundBlock, refundableCents, fromCents } from "@/features/admin/payments";
import { METHOD_LABELS, PURPOSE_LABELS, formatAmount, paymentState } from "@/features/payments/status";
import { useAsync } from "@/hooks/useAsync";
import { getPayment } from "@/services/admin/payment.service";
import type { AdminRefund } from "@/types/payment";
import { BuildingIcon } from "../AdminIcons";
import { AdminCard } from "../controls";
import { BackLink, EmptyState, ErrorState, LoadingRows, Meta, PageHeader, StatusPill, panel, useAdminToast } from "../ui";
import { RefundDialog } from "./RefundDialog";
import { RefundList } from "./RefundList";

const dash = (v: string | null | undefined) => (v ? v : "—");
const mono = (v: string | null | undefined) => (v ? <span className="break-all font-mono text-xs">{v}</span> : "—");

/**
 * One payment with everything the server knows: who paid, for which booking, the platform fee, every refund, the earnings
 * ledger entries it produced and the PayPal events received for it. Refunds start here. Nothing on this page is computed
 * from a browser response: after every change the page is read again from the server.
 */
export function PaymentDetailsView({ id }: { id: string }) {
  const notify = useAdminToast();
  const numeric = /^\d{1,10}$/.test(id) ? Number(id) : null;
  const { data, loading, error, reload } = useAsync(async () => (numeric === null ? null : await getPayment(numeric)), [numeric]);
  const [refunding, setRefunding] = useState(false);
  const back = <BackLink href="/admin/payments">All payments</BackLink>;

  if (loading && !data) {
    return (
      <>
        <PageHeader title="Payment" back={back} />
        <LoadingRows label="Loading payment" rows={4} />
      </>
    );
  }
  if (error && !data) {
    return (
      <>
        <PageHeader title="Payment" back={back} />
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (!data) {
    return (
      <>
        <PageHeader title="Payment not found" back={back} />
        <div className={panel}>
          <EmptyState title="We could not find that payment" text="The link may be out of date, or the payment no longer exists." action={<Button href="/admin/payments" variant="navy">Back to payments</Button>} />
        </div>
      </>
    );
  }

  const { payment: p, booking, refunds, earnings, webhookEvents } = data;
  const refundable = refundableCents(p);
  const block = refundBlock(p, refunds);

  function refunded(r: AdminRefund) {
    setRefunding(false);
    if (r.status === "successful") notify("Refund completed. PayPal confirmed it.");
    else if (r.status === "pending") notify("Refund started. PayPal has not confirmed it yet: use “Check with PayPal” to update it.");
    else notify("PayPal did not complete the refund.", "error");
    reload();
  }

  return (
    <>
      <PageHeader
        back={back}
        title={`Payment ${p.reference}`}
        description={`${PURPOSE_LABELS[p.purpose]} by ${p.customerName} for booking ${p.bookingReference ?? `#${p.reservationId}`}`}
        action={
          <>
            <Button href={`/admin/reservations/${p.reservationId}`} variant="outline-navy">Booking</Button>
            <Button href={`/admin/customers/${p.customerId}`} variant="outline-navy"><UserIcon width={18} height={18} /> Customer</Button>
            <Button href={`/admin/partners/${p.partnerId}`} variant="outline-navy"><BuildingIcon width={18} height={18} /> Partner</Button>
          </>
        }
      />

      {error ? (
        <div className="mb-6">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : null}

      {p.needsReview ? (
        <p role="alert" className="mb-6 flex items-start gap-2 rounded-xl border border-[#B3261E]/25 bg-[#FBEAE9] p-4 text-sm font-medium text-[#8E1D17]">
          <AlertIcon width={18} height={18} className="mt-0.5 shrink-0" />
          <span>This payment needs a person to review it{p.reviewReason ? `: ${p.reviewReason}` : "."} PayPal reported a dispute or reversal; the system does not change money on its own.</span>
        </p>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <AdminCard title="Payment">
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Meta label="Status" value={<PaymentStateBadge state={paymentState(p)} />} />
            <Meta label="Purpose" value={PURPOSE_LABELS[p.purpose]} />
            <Meta label="Amount paid" value={formatAmount(p.amount, p.currency)} />
            <Meta label="Refunded so far" value={formatAmount(p.refundedAmount, p.currency)} />
            <Meta label="Method" value={METHOD_LABELS[p.method]} />
            <Meta label="Platform fee taken" value={formatAmount(p.platformFeeAmount, p.currency)} />
            <Meta label="Started" value={formatIsoDateTime(p.createdAt)} />
            <Meta label="Paid" value={p.paidAt ? formatIsoDateTime(p.paidAt) : "—"} />
            <Meta label="Gateway" value={`${p.gateway} (${p.gatewayEnvironment})`} />
            <Meta label="PayPal status" value={dash(p.gatewayStatus)} />
            <div className="sm:col-span-2"><Meta label="PayPal order" value={mono(p.gatewayOrderId)} /></div>
            <div className="sm:col-span-2"><Meta label="PayPal capture" value={mono(p.gatewayCaptureId)} /></div>
            <div className="sm:col-span-2"><Meta label="Seller account" value={mono(p.sellerMerchantId)} /></div>
            {p.failureCode ? <div className="sm:col-span-2"><Meta label="Failure reason" value={p.failureCode} /></div> : null}
          </dl>
        </AdminCard>

        <div className="space-y-6">
          <AdminCard title="Booking payments" description="All payments on this booking, from the server.">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Meta label="Payment status" value={<BookingPaymentBadge status={booking.paymentStatus} />} />
              <Meta label="Booking total" value={formatAmount(booking.total, booking.currency)} />
              <Meta label="Paid" value={formatAmount(booking.paid, booking.currency)} />
              <Meta label="Refunded" value={formatAmount(booking.refunded, booking.currency)} />
              <Meta label="Net paid" value={formatAmount(booking.netPaid, booking.currency)} />
              <Meta label="Still to pay" value={formatAmount(booking.outstanding, booking.currency)} />
            </dl>
            <p className="mt-4 text-sm"><Link href={`/admin/reservations/${p.reservationId}`} className="font-semibold text-navy-900 hover:text-gold-700">Open booking {p.bookingReference ?? `#${p.reservationId}`}</Link></p>
          </AdminCard>

          <AdminCard title="Customer and partner">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Meta label="Customer" value={<Link href={`/admin/customers/${p.customerId}`} className="hover:text-gold-700">{p.customerName}</Link>} />
              <Meta label="Customer email" value={p.customerEmail} />
              <Meta label="Partner" value={<Link href={`/admin/partners/${p.partnerId}`} className="hover:text-gold-700">{p.partnerCompanyName}</Link>} />
              <Meta label="Booking status" value={<StatusPill tone="navy">{p.reservationStatus.replace(/^./, (c) => c.toUpperCase())}</StatusPill>} />
            </dl>
          </AdminCard>
        </div>

        <AdminCard
          title="Refunds"
          description="Refunds are sent to PayPal and recorded only once PayPal confirms them. A refund can be full or partial and never more than what was captured."
          className="lg:col-span-2"
          action={block === null ? <Button variant="navy" onClick={() => setRefunding(true)}>Refund payment</Button> : undefined}
        >
          <dl className="mb-5 grid gap-x-6 gap-y-5 sm:grid-cols-3">
            <Meta label="Captured" value={formatAmount(p.status === "successful" ? p.amount : 0, p.currency)} />
            <Meta label="Refunded" value={formatAmount(p.refundedAmount, p.currency)} />
            <Meta label="Still refundable" value={formatAmount(fromCents(refundable), p.currency)} />
          </dl>
          {block ? <p className="mb-5 rounded-xl bg-navy-900/[0.04] p-3 text-sm text-navy-700">{REFUND_BLOCK_TEXT[block]}</p> : null}
          {refunds.length === 0 ? <p className="text-sm text-muted">No refunds have been made on this payment.</p> : <RefundList refunds={refunds} onChanged={reload} />}
        </AdminCard>

        <AdminCard title="Commission and partner earnings" description="What the earnings ledger recorded for this payment. Refunds appear as negative entries." className="lg:col-span-2">
          {earnings.length === 0 ? (
            <p className="text-sm text-muted">Nothing is recorded yet. An entry is written when PayPal confirms the payment.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[36rem] text-sm">
                <caption className="sr-only">Earnings ledger entries</caption>
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-navy-700">
                    <th scope="col" className="py-2 pr-4">Entry</th>
                    <th scope="col" className="py-2 pr-4">Amount</th>
                    <th scope="col" className="py-2 pr-4">Commission</th>
                    <th scope="col" className="py-2 pr-4">Partner</th>
                    <th scope="col" className="py-2 pr-4">Payout</th>
                    <th scope="col" className="py-2">Recorded</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-900/10">
                  {earnings.map((e) => (
                    <tr key={e.id}>
                      <td className="py-2.5 pr-4 font-medium">{e.entryType === "payment" ? "Payment" : "Refund"}</td>
                      <td className="py-2.5 pr-4">{formatAmount(e.grossAmount, p.currency)}</td>
                      <td className="py-2.5 pr-4">{formatAmount(e.commissionAmount, p.currency)}</td>
                      <td className="py-2.5 pr-4">{formatAmount(e.partnerAmount, p.currency)}</td>
                      <td className="py-2.5 pr-4">{e.payoutStatus === "paid" ? "Paid out" : "Not paid out"}</td>
                      <td className="py-2.5 whitespace-nowrap">{formatIsoDateTime(e.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminCard>

        <AdminCard title="PayPal events" description="Notifications PayPal sent about this payment." className="lg:col-span-2">
          {webhookEvents.length === 0 ? (
            <p className="text-sm text-muted">No PayPal events have been received for this payment.</p>
          ) : (
            <ul className="divide-y divide-navy-900/10 text-sm">
              {webhookEvents.map((w) => (
                <li key={w.eventId} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <span className="font-mono text-xs font-semibold">{w.eventType}</span>
                  <span className="text-xs text-muted">{dash(w.outcome)} · {formatIsoDateTime(w.receivedAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      </div>

      {refunding ? <RefundDialog payment={p} refundable={refundable} onClose={() => setRefunding(false)} onDone={refunded} /> : null}
    </>
  );
}
