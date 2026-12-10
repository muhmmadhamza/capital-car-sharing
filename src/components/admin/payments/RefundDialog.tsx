"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { TextareaField } from "@/components/ui/FormControls";
import { REASON_MAX, fromCents, refundRequest, validateRefund, type RefundDraft } from "@/features/admin/payments";
import { createKeyRing } from "@/features/payments/idempotency";
import { formatAmount } from "@/features/payments/status";
import { refundPayment } from "@/services/admin/payment.service";
import { errorMessage, isServiceError } from "@/services/errors";
import type { AdminPayment, AdminRefund } from "@/types/payment";
import { Modal } from "../ui";

/**
 * Starts a full or partial refund. The amount can never exceed what is still refundable and a reason is required; the
 * server checks both again and PayPal confirms the result. One Idempotency-Key is kept for as long as the outcome is
 * unknown (a timeout, a 502), so pressing the button again can never refund twice.
 */
export function RefundDialog({
  payment,
  refundable,
  onClose,
  onDone,
}: {
  payment: AdminPayment;
  /** Cents still refundable, from the server's own numbers. */
  refundable: number;
  onClose: () => void;
  onDone: (refund: AdminRefund) => void;
}) {
  const keys = useRef(createKeyRing());
  const [draft, setDraft] = useState<RefundDraft>({ mode: "full", amount: "", reason: "" });
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const errors = validateRefund(draft, refundable);
  const invalid = Object.keys(errors).length > 0;
  const max = fromCents(refundable);

  // A different amount or reason is a different refund: it gets its own key.
  const attempt = () => `${draft.mode}|${draft.mode === "partial" ? draft.amount.trim() : ""}|${draft.reason.trim()}`;

  async function submit() {
    setTouched(true);
    if (invalid || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const { refund } = await refundPayment(payment.id, refundRequest(draft), keys.current.keyFor(attempt()));
      keys.current.settle();
      onDone(refund);
    } catch (e) {
      // 409 / 422 / 403 / 404 are definite answers: a new attempt needs a new key. Anything else may have reached PayPal.
      if (isServiceError(e) && ["conflict", "invalid_input", "forbidden", "not_found"].includes(e.code)) keys.current.settle();
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const label = (text: string, value: RefundDraft["mode"], hint: string) => (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-navy-900/15 p-3 has-[:checked]:border-navy-900 has-[:checked]:bg-navy-900/[0.03]">
      <input type="radio" name="refund-mode" value={value} checked={draft.mode === value} disabled={busy} onChange={() => setDraft((d) => ({ ...d, mode: value }))} className="mt-1 h-4 w-4 accent-navy-900" />
      <span>
        <span className="block text-sm font-semibold text-navy-900">{text}</span>
        <span className="block text-xs text-muted">{hint}</span>
      </span>
    </label>
  );

  return (
    <Modal title="Refund this payment" description={`Payment ${payment.reference} · ${formatAmount(payment.amount, payment.currency)} paid, ${formatAmount(max, payment.currency)} can still be refunded.`} onClose={onClose} busy={busy}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-4"
      >
        <fieldset className="space-y-2" disabled={busy}>
          <legend className="mb-1.5 text-sm font-medium text-navy-900">Refund</legend>
          {label(`Everything that is left (${formatAmount(max, payment.currency)})`, "full", "The server refunds exactly the remaining amount.")}
          {label("Part of it", "partial", "Enter the amount to return to the customer.")}
        </fieldset>

        {draft.mode === "partial" ? (
          <FormField
            label={`Amount (${payment.currency})`}
            inputMode="decimal"
            autoComplete="off"
            value={draft.amount}
            onChange={(e) => setDraft((d) => ({ ...d, amount: e.target.value }))}
            error={touched || draft.amount !== "" ? errors.amount : undefined}
            hint={`At most ${formatAmount(max, payment.currency)}.`}
            disabled={busy}
          />
        ) : null}

        <TextareaField
          label="Reason"
          value={draft.reason}
          maxLength={REASON_MAX}
          onChange={(e) => setDraft((d) => ({ ...d, reason: e.target.value }))}
          error={touched ? errors.reason : undefined}
          hint="Required. Saved with the refund so it can be looked up later."
          disabled={busy}
        />

        <p className="rounded-xl bg-navy-900/[0.04] p-3 text-xs text-navy-700">PayPal sends the money back to the customer&apos;s original payment method. A refund cannot be undone.</p>

        {error ? (
          <p role="alert" className="rounded-xl border border-[#B3261E]/25 bg-[#FBEAE9] p-3 text-sm font-medium text-[#8E1D17]">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline-navy" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="navy" disabled={busy || (touched && invalid)}>
            {busy ? "Refunding…" : draft.mode === "full" ? "Refund in full" : "Refund this amount"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
