"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { FormAlert } from "@/components/ui/FormField";
import { changeCustomerStatus } from "@/services/admin/customer.service";
import { errorMessage, isServiceError } from "@/services/errors";
import type { AdminCustomer, AdminCustomerDetail, CustomerAction } from "@/types/admin";
import { Modal, useAdminToast } from "../ui";

type Target = Pick<AdminCustomer, "id" | "name">;

/** Same limits the API enforces. */
const REASON_MIN = 3;
const REASON_MAX = 500;

const COPY: Record<CustomerAction, { title: (name: string) => string; text: string; confirm: string; done: (name: string) => string }> = {
  suspend: {
    title: (n) => `Suspend ${n}?`,
    text: "They are signed out at their next request and cannot log in until the suspension is lifted. Existing bookings are not cancelled.",
    confirm: "Suspend customer",
    done: (n) => `${n} has been suspended.`,
  },
  activate: {
    title: (n) => `Activate ${n}?`,
    text: "This lifts the suspension, so they can log in again. It is recorded as “Activated”.",
    confirm: "Activate customer",
    done: (n) => `${n} has been activated.`,
  },
  reactivate: {
    title: (n) => `Reactivate ${n}?`,
    text: "This lifts the suspension, so they can log in again. It is recorded as “Reactivated”.",
    confirm: "Reactivate customer",
    done: (n) => `${n} has been reactivated.`,
  },
};

/** Confirmation for a status change. The reason is required to suspend and optional otherwise. */
function StatusDialog({
  target,
  action,
  onClose,
  onDone,
  onStale,
}: {
  target: Target;
  action: CustomerAction;
  onClose: () => void;
  onDone: (customer: AdminCustomerDetail) => void;
  /** The account is no longer in the state this screen showed. */
  onStale: (message: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [fieldError, setFieldError] = useState<string>();
  const required = action === "suspend";
  const copy = COPY[action];

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const text = reason.trim();
    if (required && text.length < REASON_MIN) {
      setFieldError(text ? `The reason must be at least ${REASON_MIN} characters.` : "Enter a reason for the suspension.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      onDone(await changeCustomerStatus(target.id, action, text || undefined));
    } catch (err) {
      if (isServiceError(err) && (err.code === "conflict" || err.code === "not_found")) {
        onStale(err.message);
        return;
      }
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  const confirmLabel = busy ? "Saving…" : copy.confirm;

  return (
    <Modal title={copy.title(target.name)} description={copy.text} onClose={onClose} busy={busy}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <div>
          <label htmlFor="customer-status-reason" className="mb-1.5 block text-sm font-medium text-navy-900">
            Reason{required ? "" : " (optional)"}
          </label>
          <textarea
            id="customer-status-reason"
            value={reason}
            rows={3}
            maxLength={REASON_MAX}
            required={required}
            aria-invalid={fieldError ? true : undefined}
            aria-describedby="customer-status-reason-help"
            onChange={(e) => {
              setReason(e.target.value);
              setFieldError(undefined);
            }}
            className="w-full rounded-lg border border-navy-900/20 bg-white px-3 py-2 text-sm text-ink focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-gold-500/60"
          />
          <p id="customer-status-reason-help" className={`mt-1.5 text-xs ${fieldError ? "font-medium text-[#8E1D17]" : "text-muted"}`}>
            {fieldError ?? `Only admins see this. ${required ? `${REASON_MIN} to ` : "Up to "}${REASON_MAX} characters.`}
          </p>
        </div>
        <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
          <Button variant="outline-navy" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {required ? (
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 items-center justify-center rounded-lg bg-[#B3261E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#8E1D17] disabled:opacity-60"
            >
              {confirmLabel}
            </button>
          ) : (
            <Button type="submit" variant="navy" disabled={busy}>
              {confirmLabel}
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

/**
 * Suspend / activate / reactivate, shared by the customers list and the customer page.
 * Nothing changes on screen until the server confirms; then `onChanged` refreshes the data.
 * It receives the updated profile, or nothing when the screen was out of date and must re-read.
 */
export function useCustomerActions({ onChanged }: { onChanged: (customer?: AdminCustomerDetail) => void }) {
  const notify = useAdminToast();
  const [pending, setPending] = useState<{ target: Target; action: CustomerAction }>();
  const close = () => setPending(undefined);

  const dialogs: ReactNode = pending ? (
    <StatusDialog
      target={pending.target}
      action={pending.action}
      onClose={close}
      onDone={(customer) => {
        close();
        notify(COPY[pending.action].done(pending.target.name));
        onChanged(customer);
      }}
      onStale={(message) => {
        close();
        notify(message, "error");
        onChanged();
      }}
    />
  ) : null;

  return { request: (target: Target, action: CustomerAction) => setPending({ target, action }), dialogs };
}
