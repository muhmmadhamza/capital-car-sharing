"use client";

import { useState, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { XCircleIcon } from "@/components/ui/Icons";
import { carLabel } from "@/features/admin/format";
import { activateCar, approveCar, rejectCar, suspendCar } from "@/services/admin/car.service";
import { errorMessage } from "@/services/errors";
import type { AdminCarView, CarApprovalStatus } from "@/types/admin";
import { CheckCircleIcon, PauseCircleIcon } from "../AdminIcons";
import { useAdminToast, type RowAction } from "../ui";

type Target = AdminCarView;

/** The actions that make sense for a car's current approval status. Shared by the list and the car page. */
export function carMenu(
  car: Pick<AdminCarView, "id" | "approvalStatus">,
  a: { approve: () => void; reject: () => void; suspend: () => void; activate: () => void },
  options: { includeView?: boolean } = {},
): RowAction[] {
  const menu: RowAction[] = [];
  if (options.includeView) menu.push({ label: "View car", href: `/admin/cars/${car.id}` });
  if (car.approvalStatus === "pending" || car.approvalStatus === "rejected") menu.push({ label: "Approve", icon: CheckCircleIcon, onClick: a.approve });
  if (car.approvalStatus === "pending") menu.push({ label: "Reject", icon: XCircleIcon, tone: "danger", onClick: a.reject });
  if (car.approvalStatus === "suspended") menu.push({ label: "Activate", icon: CheckCircleIcon, onClick: a.activate });
  if (car.approvalStatus === "approved") menu.push({ label: "Suspend", icon: PauseCircleIcon, tone: "danger", onClick: a.suspend });
  return menu;
}

/**
 * Approval workflow, shared by the cars list and the car page.
 *
 * Status changes show at once: the screen's `apply` shows the change, and if the service
 * refuses it the hook calls `apply(id, undefined)` so the screen can undo it. `onChanged`
 * then reloads the screen so it shows what the server actually stored.
 *
 * Editing and deleting are not offered: the API has no admin endpoint for either.
 */
export function useCarActions({ apply, onChanged }: { apply: (id: string, patch: Partial<AdminCarView> | undefined) => void; onChanged: () => void }) {
  const notify = useAdminToast();
  const [approving, setApproving] = useState<Target>();
  const [rejecting, setRejecting] = useState<Target>();
  const [suspending, setSuspending] = useState<Target>();

  async function move(car: Target, to: CarApprovalStatus, call: (id: string) => Promise<AdminCarView>, done: string) {
    apply(car.id, { approvalStatus: to });
    try {
      await call(car.id);
      notify(done);
    } catch (err) {
      apply(car.id, undefined);
      notify(errorMessage(err), "error");
    }
    onChanged();
  }

  const dialogs: ReactNode = (
    <>
      {approving ? (
        <ConfirmDialog
          title={`Approve ${carLabel(approving)}?`}
          tone="navy"
          confirmLabel="Approve"
          cancelLabel="Cancel"
          onCancel={() => setApproving(undefined)}
          onConfirm={() => {
            const car = approving;
            setApproving(undefined);
            void move(car, "approved", approveCar, `${carLabel(car)} has been approved.`);
          }}
        >
          Renters can find and book the car once it is approved, as long as it is available and its partner is active.
        </ConfirmDialog>
      ) : null}
      {rejecting ? (
        <ConfirmDialog
          title={`Reject ${carLabel(rejecting)}?`}
          confirmLabel="Reject"
          cancelLabel="Cancel"
          onCancel={() => setRejecting(undefined)}
          onConfirm={() => {
            const car = rejecting;
            setRejecting(undefined);
            void move(car, "rejected", rejectCar, `${carLabel(car)} has been rejected.`);
          }}
        >
          The listing stays hidden from renters. You can approve it later if the partner fixes the issue.
        </ConfirmDialog>
      ) : null}
      {suspending ? (
        <ConfirmDialog
          title={`Suspend ${carLabel(suspending)}?`}
          confirmLabel="Suspend"
          cancelLabel="Cancel"
          onCancel={() => setSuspending(undefined)}
          onConfirm={() => {
            const car = suspending;
            setSuspending(undefined);
            void move(car, "suspended", suspendCar, `${carLabel(car)} has been suspended.`);
          }}
        >
          The car stops appearing to renters while it is suspended. Existing reservations are not changed. You can activate it again at any time.
        </ConfirmDialog>
      ) : null}
    </>
  );

  return {
    /** Pending or rejected -> approved. */
    requestApprove: (c: Target) => setApproving(c),
    /** Suspended -> approved. */
    activate: (c: Target) => void move(c, "approved", activateCar, `${carLabel(c)} is Active again.`),
    requestReject: (c: Target) => setRejecting(c),
    requestSuspend: (c: Target) => setSuspending(c),
    dialogs,
  };
}
