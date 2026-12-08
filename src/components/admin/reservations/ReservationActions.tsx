"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { adminActions, type StatusAction } from "@/features/reservations/status";
import { errorMessage, isServiceError } from "@/services/errors";
import type { ReservationStatus } from "@/types/reservation";
import { useAdminToast } from "../ui";

/** What each admin action says in its confirmation dialog, and in the message after it succeeds. */
const COPY: Record<ReservationStatus, { title: string; text: string; confirm: string; done: string; tone: "navy" | "danger" } | undefined> = {
  confirmed: {
    title: "Approve this booking?",
    text: "The request is confirmed and the car stays reserved for these dates.",
    confirm: "Approve booking",
    done: "Booking approved.",
    tone: "navy",
  },
  rejected: {
    title: "Reject this booking?",
    text: "The booking is closed and the car's dates are released. A rejected booking cannot be reopened.",
    confirm: "Reject booking",
    done: "Booking rejected.",
    tone: "danger",
  },
  cancelled: {
    title: "Cancel this booking?",
    text: "The booking is closed and the car's dates are released. A cancelled booking cannot be reopened.",
    confirm: "Cancel booking",
    done: "Booking cancelled.",
    tone: "danger",
  },
  completed: {
    title: "Mark this booking as completed?",
    text: "Use this once the trip is finished. The server only allows it after the pickup time, and the booking cannot be changed afterwards.",
    confirm: "Mark completed",
    done: "Booking marked as completed.",
    tone: "navy",
  },
  pending: undefined,
};

const REASON_MIN = 3;
const REASON_MAX = 500;

/**
 * The next valid steps for one booking, each behind a confirmation dialog. Reject and cancel ask for a reason first
 * (3 to 500 characters, the same limits the server enforces). Nothing is changed in the browser: the server's answer
 * replaces the page's data, and if the server refuses (409 invalid step, 422 bad reason, 403, 404) its message is shown
 * in the dialog. A refusal because the booking changed meanwhile also refreshes the page so the buttons are current.
 */
export function ReservationActions({
  status,
  onAct,
  onStale,
}: {
  status: ReservationStatus;
  /** Sends the change to the server and shows what it answered. Rejects with the server's error. */
  onAct: (to: ReservationStatus, reason?: string) => Promise<void>;
  /** The booking was changed by someone else: reload it. */
  onStale?: () => void;
}) {
  const notify = useAdminToast();
  const [action, setAction] = useState<StatusAction>();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const actions = adminActions(status);
  if (actions.length === 0) return <p className="text-sm text-muted">This booking is final and can no longer be changed.</p>;

  const copy = action ? COPY[action.to] : undefined;
  const trimmed = reason.trim();
  const reasonOk = trimmed.length >= REASON_MIN && trimmed.length <= REASON_MAX;

  function open(a: StatusAction) {
    setAction(a);
    setReason("");
    setError(undefined);
  }

  async function confirm() {
    if (!action || !copy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onAct(action.to, action.needsReason ? trimmed : undefined);
      setAction(undefined);
      notify(copy.done);
    } catch (e) {
      setError(errorMessage(e));
      if (isServiceError(e) && e.code === "conflict") onStale?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row xl:flex-col">
        {actions.map((a) =>
          a.danger ? (
            <button
              key={a.to}
              type="button"
              onClick={() => open(a)}
              className="inline-flex h-11 items-center justify-center rounded-lg border border-[#B3261E]/40 px-5 text-sm font-semibold text-[#8E1D17] transition-colors hover:bg-[#FBEAE9]"
            >
              {a.label}
            </button>
          ) : (
            <Button key={a.to} onClick={() => open(a)}>
              {a.label}
            </Button>
          ),
        )}
      </div>

      {action && copy ? (
        <ConfirmDialog
          title={copy.title}
          tone={copy.tone}
          confirmLabel={copy.confirm}
          cancelLabel="Go back"
          busy={busy}
          confirmDisabled={action.needsReason && !reasonOk}
          error={error}
          onConfirm={confirm}
          onCancel={() => setAction(undefined)}
        >
          <p>{copy.text}</p>
          {action.needsReason ? (
            <div className="mt-4">
              <label htmlFor="status-reason" className="block text-sm font-semibold text-navy-900">
                Reason (required)
              </label>
              <p className="mt-0.5 text-xs text-muted">The customer can see this. {REASON_MIN} to {REASON_MAX} characters.</p>
              <textarea
                id="status-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={REASON_MAX}
                rows={3}
                disabled={busy}
                className="mt-2 w-full rounded-lg border border-navy-900/20 bg-white px-3 py-2 text-sm text-ink focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-gold-500/60"
              />
              <p className="mt-1 text-xs text-muted" aria-live="polite">{trimmed.length}/{REASON_MAX}</p>
            </div>
          ) : null}
        </ConfirmDialog>
      ) : null}
    </div>
  );
}
