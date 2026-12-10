"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "@/components/customer/States";
import { Button } from "@/components/ui/Button";
import { numericId } from "@/services/mappers/common";
import { errorMessage } from "@/services/errors";
import { payments } from "@/services/payments";
import type { PaymentOutcome } from "@/types/payment";
import { PaymentStateBadge } from "./PaymentBadges";
import { outcomeNotice } from "./ReservationPaymentPanel";
import { paymentState } from "@/features/payments/status";

/**
 * Where PayPal sends a buyer who left the site to pay. The query string only says WHICH payment; the result always
 * comes from the server (capture after approval, cancel after abandoning).
 */
export function PaymentReturn({ action }: { action: "capture" | "cancel" }) {
  const id = numericId(useSearchParams().get("paymentId") ?? "");
  const [outcome, setOutcome] = useState<PaymentOutcome>();
  const [error, setError] = useState<string>();
  const started = useRef(false);

  useEffect(() => {
    if (id === null || started.current) return;
    started.current = true; // never send the request twice
    payments[action](id)
      .then(setOutcome)
      .catch((e) => setError(errorMessage(e)));
  }, [id, action]);

  const history = <Button href="/customer/payments">Go to Payments</Button>;
  if (id === null) return <EmptyBlock title="Check your payments" text="We could not tell which payment this was. Your payment history shows its real status." action={history} />;
  if (error) {
    return (
      <div className="space-y-4">
        <ErrorBlock message={error} />
        {history}
      </div>
    );
  }
  if (!outcome) return <LoadingBlock label="Confirming with PayPal" rows={1} />;

  return (
    <EmptyBlock
      title={outcomeNotice(outcome).text}
      text={`Reference ${outcome.payment.reference}`}
      action={
        <div className="flex flex-col items-center gap-3">
          <PaymentStateBadge state={paymentState(outcome.payment)} />
          <Button href={`/customer/reservations/${outcome.payment.reservationId}`}>View booking</Button>
        </div>
      }
    />
  );
}
