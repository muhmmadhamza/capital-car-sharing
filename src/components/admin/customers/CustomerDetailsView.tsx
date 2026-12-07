"use client";

import Link from "next/link";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ListIcon } from "@/components/ui/Icons";
import { CUSTOMER_STATUS_LABELS, customerTone } from "@/features/admin/status";
import { VERIFICATION_LABELS, verificationTone } from "@/features/verification/status";
import { useAsync } from "@/hooks/useAsync";
import { formatIsoDate } from "@/lib/date";
import { getCustomerById } from "@/services/admin/customer.service";
import type { AdminCustomerStatusChange } from "@/types/admin";
import { CheckCircleIcon, PauseCircleIcon } from "../AdminIcons";
import { AdminCard } from "../controls";
import { BackLink, DangerButton, EmptyState, ErrorState, LoadingRows, Meta, PageHeader, StatusPill, panel, useScrollToHash } from "../ui";
import { CustomerBookingHistory } from "./CustomerBookingHistory";
import { useCustomerActions } from "./useCustomerActions";

const HISTORY_LABELS: Record<AdminCustomerStatusChange["action"], string> = {
  suspended: "Suspended",
  activated: "Activated",
  reactivated: "Reactivated",
};

const link = "font-medium text-navy-900 underline decoration-gold-500 underline-offset-4 hover:text-gold-700";

export function CustomerDetailsView({ id }: { id: string }) {
  const { data: customer, loading, error, reload, setData } = useAsync(() => getCustomerById(id), [id]);
  useScrollToHash(Boolean(customer));

  const actions = useCustomerActions({ onChanged: (updated) => (updated ? setData(updated) : reload()) });

  const back = <BackLink href="/admin/customers">All customers</BackLink>;

  if (loading && !customer) {
    return (
      <>
        <PageHeader title="Customer" back={back} />
        <LoadingRows label="Loading customer" rows={4} />
      </>
    );
  }
  if (error && !customer) {
    return (
      <>
        <PageHeader title="Customer" back={back} />
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (!customer) {
    return (
      <>
        <PageHeader title="Customer not found" back={back} />
        <div className={panel}>
          <EmptyState title="We could not find that customer" text="The link may be out of date, or the account no longer exists." action={<Button href="/admin/customers" variant="navy">Back to customers</Button>} />
        </div>
      </>
    );
  }

  const { verification, suspension, bookings, history, allowedActions } = customer;

  return (
    <>
      <PageHeader
        back={back}
        title={customer.name}
        description={`Customer account ${customer.id}`}
        action={
          <>
            {allowedActions.includes("suspend") ? (
              <DangerButton onClick={() => actions.request(customer, "suspend")}>
                <PauseCircleIcon width={18} height={18} /> Suspend
              </DangerButton>
            ) : null}
            {allowedActions.includes("reactivate") ? (
              <Button variant="navy" onClick={() => actions.request(customer, "reactivate")}>
                <CheckCircleIcon width={18} height={18} /> Reactivate
              </Button>
            ) : null}
            {allowedActions.includes("activate") ? (
              <Button variant="outline-navy" onClick={() => actions.request(customer, "activate")}>
                Activate
              </Button>
            ) : null}
            <Button href="#reservations" variant="gold">
              <ListIcon width={18} height={18} /> Booking history
            </Button>
          </>
        }
      />

      {error ? (
        <div className="mb-6">
          <ErrorState message={`Could not refresh this customer. ${error}`} onRetry={reload} />
        </div>
      ) : null}

      {suspension ? (
        <section aria-label="Suspension" className="mb-6 rounded-2xl border border-[#B3261E]/25 bg-[#FBEAE9] p-5 sm:p-6">
          <h2 className="font-semibold text-[#8E1D17]">This account is suspended</h2>
          <p className="mt-1 break-words text-sm text-navy-900">
            {suspension.reason ? `Reason: ${suspension.reason}` : "No reason was recorded for this suspension."}
          </p>
          {suspension.suspendedAt ? (
            <p className="mt-1 text-xs text-navy-700">
              {formatIsoDate(suspension.suspendedAt)}
              {suspension.suspendedBy ? ` by ${suspension.suspendedBy}` : ""}
            </p>
          ) : null}
          {bookings.open > 0 ? (
            <p className="mt-2 text-sm font-medium text-navy-900">
              {bookings.open} open booking{bookings.open === 1 ? " is" : "s are"} still holding a car. Suspending does not cancel bookings.
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-3">
        <section aria-labelledby="customer-info" className={`${panel} min-w-0 p-5 sm:p-6 xl:col-span-2`}>
          <div className="flex flex-wrap items-center gap-4">
            <Avatar name={customer.name} className="h-16 w-16 text-xl" />
            <div className="min-w-0">
              <h2 id="customer-info" className="truncate text-xl font-semibold text-navy-900">
                {customer.name}
              </h2>
              <div className="mt-1.5">
                <StatusPill tone={customerTone(customer.status)}>{CUSTOMER_STATUS_LABELS[customer.status]}</StatusPill>
              </div>
            </div>
          </div>
          <dl className="mt-6 grid gap-x-6 gap-y-5 border-t border-navy-900/10 pt-6 sm:grid-cols-2">
            <Meta label="Email" value={<a href={`mailto:${customer.email}`} className={`${link} break-all`}>{customer.email}</a>} />
            <Meta label="Phone" value={customer.phone ? <a href={`tel:${customer.phone}`} className={link}>{customer.phone}</a> : "Not provided"} />
            <Meta label="Registration date" value={formatIsoDate(customer.createdAt)} />
            <Meta label="Account status" value={CUSTOMER_STATUS_LABELS[customer.status]} />
            <Meta label="Bookings" value={`${bookings.total} total, ${bookings.open} open`} />
            <Meta label="Last updated" value={formatIsoDate(customer.updatedAt)} />
          </dl>
        </section>

        <AdminCard
          title="Verification"
          className="min-w-0"
          action={verification.verificationId ? <Link href={`/admin/verifications/${verification.verificationId}`} className="text-sm font-semibold text-navy-900 hover:text-gold-700">Review</Link> : undefined}
        >
          <StatusPill tone={verificationTone(verification.status)}>{VERIFICATION_LABELS[verification.status]}</StatusPill>
          {verification.verificationId ? (
            <dl className="mt-5 grid gap-4 text-sm">
              {verification.submittedAt ? <Meta label="Submitted" value={formatIsoDate(verification.submittedAt)} /> : null}
              <Meta label="Reviewed" value={verification.reviewedAt ? `${formatIsoDate(verification.reviewedAt)}${verification.reviewedBy ? ` by ${verification.reviewedBy}` : ""}` : "Not yet"} />
              {verification.reason ? <Meta label="Message to customer" value={verification.reason} /> : null}
              {verification.documentsPurged ? <Meta label="Documents" value="Deleted under the retention policy" /> : null}
            </dl>
          ) : (
            <p className="mt-3 text-sm text-muted">This customer has not submitted identity documents.</p>
          )}
        </AdminCard>
      </div>

      <CustomerBookingHistory customerId={customer.id} total={bookings.total} />

      <AdminCard title="Account status history" className="mt-6">
        {history.length === 0 ? (
          <p className="text-sm text-muted">No status changes recorded.</p>
        ) : (
          <ol className="space-y-4">
            {history.map((h) => (
              <li key={h.id} className="border-l-2 border-gold-500 pl-4">
                <p className="text-sm font-semibold text-navy-900">{HISTORY_LABELS[h.action]}</p>
                <p className="text-xs text-muted">
                  {formatIsoDate(h.createdAt)} · {h.adminName ?? "Deleted admin account"}
                </p>
                {h.reason ? <p className="mt-1 break-words text-sm text-navy-900">{h.reason}</p> : null}
              </li>
            ))}
          </ol>
        )}
      </AdminCard>

      {actions.dialogs}
    </>
  );
}
