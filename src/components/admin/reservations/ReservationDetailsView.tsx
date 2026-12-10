"use client";

import Link from "next/link";
import { CarImageView } from "@/components/cars/CarImageView";
import { Button } from "@/components/ui/Button";
import { CarIcon, UserIcon } from "@/components/ui/Icons";
import { AdvanceBadge } from "@/components/customer/AdvanceBadge";
import { APPROVAL_LABELS, PARTNER_STATUS_LABELS, RESERVATION_LABELS, approvalTone, partnerTone, paymentStatusLabel, reservationTone } from "@/features/admin/status";
import { VERIFICATION_LABELS, verificationTone } from "@/features/verification/status";
import { carLabel, formatIsoDateTime } from "@/features/admin/format";
import { useAsync } from "@/hooks/useAsync";
import { formatDateTime } from "@/lib/date";
import { formatPrice } from "@/lib/utils";
import { getReservationById, setReservationStatus } from "@/services/admin/reservation.service";
import { StatusHistory } from "@/components/ui/StatusHistory";
import type { ReservationStatus } from "@/types/reservation";
import { BODY_TYPE_LABELS } from "@/types/car";
import { PaymentStateBadge } from "@/components/payments/PaymentBadges";
import { METHOD_LABELS, PURPOSE_LABELS, formatAmount, paymentState } from "@/features/payments/status";
import type { PaymentMethod } from "@/types/payment";
import { BuildingIcon } from "../AdminIcons";
import { AdminCard } from "../controls";
import { ReservationActions } from "./ReservationActions";
import { BackLink, EmptyState, ErrorState, LoadingRows, Meta, PageHeader, StatusPill, panel } from "../ui";

export function ReservationDetailsView({ id }: { id: string }) {
  const { data: r, loading, error, reload, setData } = useAsync(() => getReservationById(id), [id]);
  const back = <BackLink href="/admin/reservations">All reservations</BackLink>;

  if (loading && !r) {
    return (
      <>
        <PageHeader title="Reservation" back={back} />
        <LoadingRows label="Loading reservation" rows={4} />
      </>
    );
  }
  if (error && !r) {
    return (
      <>
        <PageHeader title="Reservation" back={back} />
        <ErrorState message={error} onRetry={reload} />
      </>
    );
  }
  if (!r) {
    return (
      <>
        <PageHeader title="Reservation not found" back={back} />
        <div className={panel}>
          <EmptyState title="We could not find that reservation" text="The link may be out of date, or the reservation no longer exists." action={<Button href="/admin/reservations" variant="navy">Back to reservations</Button>} />
        </div>
      </>
    );
  }

  // The server's answer is the booking as stored (status, history, reason), so it replaces what is on screen.
  async function act(to: ReservationStatus, reason?: string) {
    setData(await setReservationStatus(r!.id, to, reason));
  }

  const p = r.pricing;
  const pay = r.payment;
  const money = (n: number | null | undefined) => (n === null || n === undefined ? "—" : formatPrice(n));
  const dayLabel = `${r.days} day${r.days === 1 ? "" : "s"}`;

  return (
    <>
      <PageHeader
        back={back}
        title={`Reservation ${r.id}`}
        description={`${r.carName} for ${r.customerName}`}
        action={
          <>
            <Button href={`/admin/customers/${r.customerId}`} variant="outline-navy">
              <UserIcon width={18} height={18} /> Customer
            </Button>
            <Button href={`/admin/partners/${r.partnerId}`} variant="outline-navy">
              <BuildingIcon width={18} height={18} /> Partner
            </Button>
            <Button href={`/admin/cars/${r.carId}`} variant="gold">
              <CarIcon width={18} height={18} /> Car
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-2">
        <AdminCard title="Customer" action={<Link href={`/admin/customers/${r.customer.id}`} className="text-sm font-semibold text-navy-900 hover:text-gold-700">View customer</Link>}>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Meta label="Name" value={r.customer.name} />
            <Meta label="Phone" value={r.customer.phone || "—"} />
            <div className="sm:col-span-2">
              <Meta label="Email" value={r.customer.email || "—"} />
            </div>
            {r.customer.verificationStatus ? (
              <Meta label="ID verification" value={<StatusPill tone={verificationTone(r.customer.verificationStatus)}>{VERIFICATION_LABELS[r.customer.verificationStatus]}</StatusPill>} />
            ) : null}
          </dl>
        </AdminCard>

        <AdminCard title="Partner" action={<Link href={`/admin/partners/${r.partner.id}`} className="text-sm font-semibold text-navy-900 hover:text-gold-700">View partner</Link>}>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Meta label="Name" value={r.partner.name || "—"} />
            <Meta label="Company" value={r.partner.companyName || "—"} />
            <Meta label="Email / contact" value={r.partner.email || "—"} />
            <Meta label="Phone" value={r.partner.phone || "—"} />
            {r.partner.status ? <Meta label="Account status" value={<StatusPill tone={partnerTone(r.partner.status)}>{PARTNER_STATUS_LABELS[r.partner.status]}</StatusPill>} /> : null}
          </dl>
        </AdminCard>

        <AdminCard title="Vehicle" action={<Link href={`/admin/cars/${r.car.id}`} className="text-sm font-semibold text-navy-900 hover:text-gold-700">View car</Link>}>
          <div className="mb-5 aspect-[16/8] w-full overflow-hidden rounded-xl bg-navy-900">
            <CarImageView car={r.car} image={r.car.imageSrc ? { src: r.car.imageSrc, alt: `${r.car.make} ${r.car.model}`, label: carLabel(r.car) } : undefined} />
          </div>
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
            <Meta label="Make" value={r.car.make} />
            <Meta label="Model" value={r.car.model} />
            <Meta label="Year" value={r.car.year} />
            <Meta label="Car type" value={BODY_TYPE_LABELS[r.car.bodyType]} />
            <Meta label="Location" value={r.carLocationName || "—"} />
            {r.car.seats !== undefined ? <Meta label="Seats" value={r.car.seats} /> : null}
            {r.car.transmission ? <Meta label="Transmission" value={r.car.transmission} /> : null}
            {r.car.fuelType ? <Meta label="Fuel" value={r.car.fuelType} /> : null}
            {r.car.approvalStatus ? <Meta label="Listing" value={<StatusPill tone={approvalTone(r.car.approvalStatus)}>{APPROVAL_LABELS[r.car.approvalStatus]}</StatusPill>} /> : null}
          </dl>
        </AdminCard>

        <div className="space-y-6">
          <AdminCard title="Rental">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Meta label="Pickup location" value={r.pickupLocation} />
              <Meta label="Rental duration" value={dayLabel} />
              <Meta label="Pickup date / time" value={formatDateTime(r.pickupDate)} />
              <Meta label="Return date / time" value={formatDateTime(r.returnDate)} />
            </dl>
          </AdminCard>

          <AdminCard title="Pricing" description="Rate agreed at booking. Later price changes never alter it.">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Meta label="Daily rate" value={formatPrice(p.dailyPrice)} />
              <Meta label="Billable days" value={p.days} />
              {p.subtotal !== undefined ? <Meta label={`Rental (${p.days} day${p.days === 1 ? "" : "s"})`} value={formatPrice(p.subtotal)} /> : null}
              {p.serviceFee !== undefined ? <Meta label="Service fee" value={formatPrice(p.serviceFee)} /> : null}
              {p.tax !== undefined ? <Meta label="Tax" value={formatPrice(p.tax)} /> : null}
              {p.commissionAmount !== undefined ? (
                <Meta label={p.commissionPercent !== undefined ? `Platform commission (${p.commissionPercent}%)` : "Platform commission"} value={formatPrice(p.commissionAmount)} />
              ) : null}
            </dl>
            <div className="mt-5 flex items-baseline justify-between gap-4 border-t border-navy-900/10 pt-4">
              <span className="text-sm font-semibold uppercase tracking-wide text-muted">Total amount</span>
              <span className="font-display text-2xl font-semibold text-navy-900">{formatPrice(p.total)}</span>
            </div>
          </AdminCard>

          <AdminCard title="Payment" description="Online payments for this booking, as recorded by the server.">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Meta label="Payment status" value={<StatusPill tone={pay.status === "paid" ? "success" : pay.status === "not_connected" ? "navy" : "gold"}>{paymentStatusLabel(pay.status)}</StatusPill>} />
              <Meta label="Method" value={pay.method ? METHOD_LABELS[pay.method as PaymentMethod] ?? pay.method : "—"} />
              <Meta label="Amount recorded" value={money(pay.amounts.total)} />
              <Meta label="Currency" value={pay.currency ?? "—"} />
            </dl>
            {pay.message ? <p className="mt-4 text-sm text-muted">{pay.message}</p> : null}
            {pay.records.length === 0 ? (
              <p className="mt-2 text-sm text-muted">No payment records yet.</p>
            ) : (
              <ul className="mt-4 divide-y divide-navy-900/10 border-t border-navy-900/10">
                {pay.records.map((rec) => (
                  <li key={rec.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                    <div className="min-w-0">
                      <Link href={`/admin/payments/${rec.id}`} className="font-mono text-xs font-semibold text-navy-900 hover:text-gold-700">{rec.reference}</Link>
                      <p className="text-xs text-muted">{PURPOSE_LABELS[rec.purpose]} · {METHOD_LABELS[rec.method]}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-semibold">{formatAmount(rec.amount, rec.currency)}</span>
                      <PaymentStateBadge state={paymentState(rec)} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </AdminCard>

          <AdminCard title="Reservation">
            <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Meta label="Booking reference" value={<span className="font-mono text-sm font-semibold">{r.bookingReference ?? "—"}</span>} />
              <Meta label="Reservation ID" value={<span className="font-mono text-sm">{r.id}</span>} />
              <Meta label="Status" value={<StatusPill tone={reservationTone(r.status)}>{RESERVATION_LABELS[r.status]}</StatusPill>} />
              <Meta label="Booking type" value={r.bookingType === "advance" ? <AdvanceBadge bookingType="advance" /> : "Standard"} />
              <Meta label="Booked on" value={formatIsoDateTime(r.createdAt)} />
              {r.statusReason ? <Meta label="Reason" value={r.statusReason} /> : null}
            </dl>
          </AdminCard>

          <AdminCard title="Manage status" description="Every action asks for confirmation. The server checks each change: invalid steps are refused, and rejecting or cancelling needs a reason the customer can see.">
            <ReservationActions status={r.status} onAct={act} onStale={reload} />
          </AdminCard>

          <AdminCard title="Status history" description="Who changed the status, and when.">
            <StatusHistory entries={r.history} />
          </AdminCard>
        </div>
      </div>
    </>
  );
}
