"use client";

import { useState } from "react";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/customer/States";
import { Button } from "@/components/ui/Button";
import { formatAmount, METHOD_LABELS, PURPOSE_LABELS } from "@/features/payments/status";
import { useAsync } from "@/hooks/useAsync";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/services/errors";
import { payments } from "@/services/payments";
import type { Payment, PaymentOptions, PaymentOutcome, PaymentPurpose } from "@/types/payment";
import type { ReservationStatus } from "@/types/reservation";
import { BookingPaymentBadge } from "./PaymentBadges";
import { PaymentHistoryList } from "./PaymentHistoryList";
import { PayPalCheckout } from "./PayPalCheckout";

type Notice = { tone: "success" | "info" | "error"; text: string };

const noticeTones: Record<Notice["tone"], string> = {
  success: "border-[#1E6B45]/25 bg-[#E7F4EC] text-[#14543A]",
  info: "border-gold-700/30 bg-gold-500/10 text-navy-900",
  error: "border-[#B3261E]/25 bg-[#FBEAE9] text-[#8E1D17]",
};

/** Words for the server's answer. Nothing here is decided by the browser. */
export function outcomeNotice({ payment }: PaymentOutcome): Notice {
  const amount = formatAmount(payment.amount, payment.currency);
  switch (payment.status) {
    case "successful":
      return { tone: "success", text: `Payment of ${amount} received and confirmed with PayPal.` };
    case "pending":
      return { tone: "info", text: `Your payment of ${amount} is still pending at PayPal. It is not complete yet.` };
    case "failed":
      return { tone: "error", text: `The payment of ${amount} failed. You can try again or use another method.` };
    default:
      return { tone: "info", text: "The payment attempt was cancelled. Nothing was charged." };
  }
}

function whyNotPayable(o: PaymentOptions, status: ReservationStatus): string {
  if (status === "pending") return "You can pay once the car owner has confirmed this booking.";
  if (status === "cancelled" || status === "rejected") return `This booking is ${status}, so there is nothing to pay.`;
  if (o.outstanding <= 0) return "This booking is fully paid.";
  return "Online payment is not available for this booking right now. Please contact support.";
}

function PendingPayment({ payment, onDone }: { payment: Payment; onDone: (notice: Notice) => void }) {
  const [working, setWorking] = useState<"capture" | "verify" | "cancel">();
  const processing = !!payment.gatewayCaptureId;

  async function run(action: "capture" | "verify" | "cancel") {
    setWorking(action);
    try {
      onDone(outcomeNotice(await payments[action](payment.id)));
    } catch (e) {
      onDone({ tone: "error", text: errorMessage(e) });
    } finally {
      setWorking(undefined);
    }
  }

  return (
    <div className="rounded-xl border border-gold-700/40 bg-gold-500/10 p-4">
      <p className="text-sm font-semibold text-navy-900">
        {formatAmount(payment.amount, payment.currency)} payment pending ({METHOD_LABELS[payment.method]})
      </p>
      <p className="mt-1 text-xs leading-relaxed text-navy-700">
        {processing
          ? "PayPal is still processing it. Check the status before doing anything else."
          : "This attempt was started but not finished. If you already approved it at PayPal, complete it. Otherwise cancel it and start again."}
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button variant="navy" onClick={() => run("verify")} disabled={!!working}>
          {working === "verify" ? "Checking…" : "Check status"}
        </Button>
        {!processing && payment.gatewayOrderId ? (
          <Button variant="outline-navy" onClick={() => run("capture")} disabled={!!working}>
            {working === "capture" ? "Completing…" : "Complete payment"}
          </Button>
        ) : null}
        {!processing ? (
          <Button variant="outline-navy" onClick={() => run("cancel")} disabled={!!working}>
            {working === "cancel" ? "Cancelling…" : "Cancel attempt"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Balance, checkout and history for one booking. Remount (via `key`) when the booking status changes. */
export function ReservationPaymentPanel({ reservationId, status }: { reservationId: number; status: ReservationStatus }) {
  const { data, loading, error, reload } = useAsync(
    () => Promise.all([payments.getOptions(reservationId), payments.list({ reservationId, limit: 100 })]),
    [reservationId],
  );
  const [chosen, setChosen] = useState<PaymentPurpose>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>();

  const done = (next: Notice) => {
    setNotice(next);
    reload();
  };

  if (!data) {
    if (error) return <ErrorBlock message={error} onRetry={reload} />;
    return <LoadingBlock label="Loading payment details" rows={1} />;
  }

  const [o, { payments: history }] = data;
  const pending = history.find((p) => p.status === "pending");
  const option = o.options.find((x) => x.purpose === chosen) ?? o.options[0];
  const closed = status === "cancelled" || status === "rejected";

  const figures: [string, number][] = [
    ["Booking total", o.total],
    ["Paid", o.paid],
    ...(o.refunded > 0 ? ([["Refunded", o.refunded]] as [string, number][]) : []),
    // A cancelled or rejected booking has no balance to collect.
    ["Remaining balance", closed ? 0 : o.outstanding],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm text-muted">Payment status</span>
        <BookingPaymentBadge status={o.paymentStatus} />
      </div>

      <dl className={cn("grid grid-cols-2 gap-3", figures.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
        {figures.map(([label, value]) => (
          <div key={label} className="rounded-xl border border-navy-900/10 p-3">
            <dt className="text-xs font-medium text-muted">{label}</dt>
            <dd className="mt-0.5 font-display text-lg font-semibold text-navy-900">{formatAmount(value, o.currency)}</dd>
          </div>
        ))}
      </dl>

      <div role="status" aria-live="polite">
        {notice ? <p className={cn("rounded-lg border px-3 py-2 text-sm font-medium", noticeTones[notice.tone])}>{notice.text}</p> : null}
      </div>
      {error ? <ErrorBlock message={error} onRetry={reload} /> : null}

      {/* While PayPal is open the checkout must stay mounted, even though a pending payment now exists. */}
      {pending && !busy ? (
        <PendingPayment payment={pending} onDone={done} />
      ) : o.available && o.paypal && option ? (
        <div className="space-y-4">
          <fieldset disabled={busy || loading}>
            <legend className="mb-2 text-sm font-semibold text-navy-900">What would you like to pay?</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {o.options.map((x) => (
                <label
                  key={x.purpose}
                  className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3", x.purpose === option.purpose ? "border-navy-900 bg-navy-900/[0.04]" : "border-navy-900/15")}
                >
                  <input type="radio" name="payment-purpose" checked={x.purpose === option.purpose} onChange={() => setChosen(x.purpose)} />
                  <span>
                    <span className="block text-sm font-medium text-navy-900">{PURPOSE_LABELS[x.purpose]}</span>
                    <span className="block font-display text-base font-semibold text-navy-900">{formatAmount(x.amount, o.currency)}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          <PayPalCheckout
            reservationId={reservationId}
            purpose={option.purpose}
            amount={option.amount}
            currency={o.currency}
            config={o.paypal}
            methods={o.methods}
            onBusy={(value) => {
              setBusy(value);
              if (value) setNotice(undefined);
            }}
            onOutcome={(outcome) => done(outcomeNotice(outcome))}
            onFailure={(text) => done({ tone: "error", text })}
          />
        </div>
      ) : (
        <p className="text-sm text-muted">{whyNotPayable(o, status)}</p>
      )}

      <div>
        <h3 className="mb-3 text-sm font-semibold text-navy-900">Transaction history</h3>
        {history.length ? <PaymentHistoryList items={history} /> : <EmptyBlock title="No transactions yet" text="Payments for this booking will be listed here." />}
      </div>
    </div>
  );
}
