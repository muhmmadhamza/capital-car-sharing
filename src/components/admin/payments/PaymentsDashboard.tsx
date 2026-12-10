"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PaymentStateBadge } from "@/components/payments/PaymentBadges";
import { AlertIcon, CheckIcon, ClockIcon, ListIcon, WalletIcon, XCircleIcon } from "@/components/ui/Icons";
import { formatIsoDateTime } from "@/features/admin/format";
import { PAGE_SIZE } from "@/features/admin/filters";
import {
  NO_PAYMENT_FILTERS,
  PAYMENT_METHOD_OPTIONS,
  PAYMENT_STATE_OPTIONS,
  filterPayments,
  isPaymentMethod,
  isPaymentStateFilter,
  needsClientFiltering,
  paymentFiltersActive,
  type PaymentFilters,
} from "@/features/admin/payments";
import { METHOD_LABELS, PURPOSE_LABELS, formatAmount, paymentState } from "@/features/payments/status";
import { useAsync } from "@/hooks/useAsync";
import { getPaymentStats, listAllPayments, listPayments } from "@/services/admin/payment.service";
import type { AdminPayment } from "@/types/payment";
import { ClearFiltersButton, DateFilter, FilterSelect, SearchInput } from "../controls";
import { EmptyState, ErrorState, LoadingRows, PageHeader, Pagination, Skeleton, StatCard, panel } from "../ui";
import { RefundHistoryPanel } from "./RefundHistoryPanel";

const th = "whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-navy-700";
const td = "px-4 py-3.5 align-middle text-sm text-navy-900";

function AmountCell({ p }: { p: AdminPayment }) {
  return (
    <>
      <p className="font-semibold">{formatAmount(p.amount, p.currency)}</p>
      {p.refundedAmount > 0 ? <p className="text-xs text-muted">{formatAmount(p.refundedAmount, p.currency)} refunded</p> : null}
    </>
  );
}

function StatusCell({ p }: { p: AdminPayment }) {
  return (
    <div className="flex flex-col items-start gap-1.5">
      <PaymentStateBadge state={paymentState(p)} />
      {p.needsReview ? <span className="rounded-full border border-[#B3261E]/25 bg-[#FBEAE9] px-2.5 py-0.5 text-xs font-semibold text-[#8E1D17]">Needs review</span> : null}
    </div>
  );
}

/**
 * Admin payment dashboard. The summary numbers come from the server (counts per status, the earnings ledger, and the
 * successful payments themselves). The table filters by status and method on the server; the search box and the date range
 * are applied to the payments loaded for the chosen status and method, because the API has no text or date filter.
 */
export function PaymentsDashboard() {
  const params = useSearchParams();
  const initialStatus = params.get("status");
  const initialMethod = params.get("method");
  const [filters, setFilters] = useState<PaymentFilters>({
    ...NO_PAYMENT_FILTERS,
    status: isPaymentStateFilter(initialStatus) ? initialStatus : "all",
    method: isPaymentMethod(initialMethod) ? initialMethod : "all",
  });
  const [page, setPage] = useState(1);
  const set = (patch: Partial<PaymentFilters>) => {
    setFilters((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  const stats = useAsync(getPaymentStats, []);

  const clientMode = needsClientFiltering(filters);
  const table = useAsync(async () => {
    const server = { status: filters.status === "all" ? undefined : filters.status, method: filters.method === "all" ? undefined : filters.method };
    if (!clientMode) {
      const r = await listPayments({ ...server, page, limit: PAGE_SIZE });
      return { kind: "page" as const, rows: r.payments, total: r.total, totalPages: r.totalPages };
    }
    const all = await listAllPayments(server);
    return { kind: "all" as const, all: all.payments, loaded: all.payments.length, total: all.total, truncated: all.truncated };
  }, [filters.status, filters.method, clientMode, clientMode ? 0 : page]);

  const data = table.data;
  const matched = useMemo(() => (data?.kind === "all" ? filterPayments(data.all, filters) : []), [data, filters]);
  const rows = data?.kind === "page" ? data.rows : data?.kind === "all" ? matched.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) : [];
  const total = data?.kind === "page" ? data.total : matched.length;
  const pageCount = data?.kind === "page" ? Math.max(1, data.totalPages) : Math.max(1, Math.ceil(matched.length / PAGE_SIZE));

  useEffect(() => {
    if (data && rows.length === 0 && total > 0 && page > pageCount) setPage(pageCount);
  }, [data, rows.length, total, page, pageCount]);

  const filtering = paymentFiltersActive(filters);
  const clear = () => {
    setFilters(NO_PAYMENT_FILTERS);
    setPage(1);
  };
  const refreshAll = () => {
    stats.reload();
    table.reload();
  };

  const counts = stats.data?.counts;

  return (
    <>
      <PageHeader title="Payments" description="Every customer payment and refund, confirmed by the server with PayPal. Open a payment to see who paid, for which booking, and to refund it." />

      {stats.error && !stats.data ? (
        <div className="mb-6">
          <ErrorState message={stats.error} onRetry={stats.reload} />
        </div>
      ) : (
        <>
          <section aria-label="Payment summary" className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
            {counts ? (
              <>
                <StatCard label="Total payments" value={counts.total} icon={ListIcon} hint={counts.cancelled ? `${counts.cancelled} cancelled` : undefined} />
                <StatCard label="Successful" value={counts.successful} icon={CheckIcon} hint={counts.refunded + counts.partiallyRefunded > 0 ? `${counts.refunded + counts.partiallyRefunded} of them refunded` : undefined} />
                <StatCard label="Pending" value={counts.pending} icon={ClockIcon} />
                <StatCard label="Failed" value={counts.failed} icon={XCircleIcon} />
                <StatCard label="Refunded" value={counts.refunded} icon={WalletIcon} hint={`${counts.partiallyRefunded} partially refunded`} />
              </>
            ) : (
              Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-36 rounded-2xl" />)
            )}
          </section>

          <section aria-label="Payment totals" className="mb-6">
            {!stats.data ? (
              <Skeleton className="h-36 rounded-2xl" />
            ) : stats.data.money.length === 0 ? (
              <p className={`${panel} p-5 text-sm text-muted`}>No money has been captured yet. Totals appear after the first successful payment.</p>
            ) : (
              <div className="space-y-4">
                {stats.data.money.map((m) => (
                  <div key={m.currency} className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <StatCard label="Captured amount" value={formatAmount(m.captured, m.currency)} icon={WalletIcon} hint={`Successful payments, ${m.currency}`} />
                    <StatCard label="Refunded amount" value={formatAmount(m.refunded, m.currency)} icon={WalletIcon} hint="Returned to customers" />
                    <StatCard label="Platform commission" value={formatAmount(m.commission, m.currency)} icon={WalletIcon} hint="After refunds" />
                    <StatCard label="Partner earnings" value={formatAmount(m.partnerEarnings, m.currency)} icon={WalletIcon} hint="After commission and refunds" />
                  </div>
                ))}
                {stats.data.moneyIncomplete ? (
                  <p role="status" className="flex items-start gap-2 rounded-xl border border-gold-700/30 bg-gold-500/15 p-3 text-sm text-navy-900">
                    <AlertIcon width={16} height={16} className="mt-0.5 shrink-0" />
                    There are more successful payments than can be added up here, so the captured and refunded amounts cover only the newest ones. Commission and partner earnings are complete.
                  </p>
                ) : null}
              </div>
            )}
          </section>
        </>
      )}

      <section className={panel} aria-label="Transactions">
        <div className="grid gap-3 border-b border-navy-900/10 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-4">
          <div className="sm:col-span-2 xl:col-span-4">
            <SearchInput value={filters.search} placeholder="Reference, booking, customer name or email, partner, or PayPal id" onChange={(v) => set({ search: v })} />
          </div>
          <FilterSelect label="Status" value={filters.status} allLabel="All statuses" options={PAYMENT_STATE_OPTIONS} onChange={(v) => set({ status: isPaymentStateFilter(v) ? v : "all" })} />
          <FilterSelect label="Method" value={filters.method} allLabel="All methods" options={PAYMENT_METHOD_OPTIONS} onChange={(v) => set({ method: isPaymentMethod(v) ? v : "all" })} />
          <DateFilter label="From" value={filters.dateFrom} max={filters.dateTo || undefined} onChange={(v) => set({ dateFrom: v })} />
          <DateFilter label="To" value={filters.dateTo} min={filters.dateFrom || undefined} onChange={(v) => set({ dateTo: v })} />
          {filtering ? (
            <div className="flex items-end sm:col-span-2 xl:col-span-4">
              <ClearFiltersButton onClick={clear} />
            </div>
          ) : null}
        </div>

        {data?.kind === "all" && data.truncated ? (
          <p role="status" className="border-b border-navy-900/10 bg-gold-500/10 px-4 py-3 text-sm text-navy-900 sm:px-5">
            Searching the newest {data.loaded} of {data.total} payments. Choose a status or method to narrow it down.
          </p>
        ) : null}

        {table.loading && !data ? (
          <div className="p-4 sm:p-5">
            <LoadingRows label="Loading payments" />
          </div>
        ) : table.error && !data ? (
          <div className="p-4 sm:p-5">
            <ErrorState message={table.error} onRetry={table.reload} />
          </div>
        ) : rows.length === 0 ? (
          table.error ? (
            <div className="p-4 sm:p-5">
              <ErrorState message={table.error} onRetry={table.reload} />
            </div>
          ) : (
            <EmptyState
              title={filtering ? "No payments match your filters" : "No payments yet"}
              text={filtering ? "Try a different search or date range, or clear the filters to see every payment." : "Payments appear here as soon as a customer pays for a booking."}
              action={filtering ? <ClearFiltersButton onClick={clear} /> : undefined}
            />
          )
        ) : (
          <div aria-busy={table.loading} className={table.loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            {table.error ? (
              <div className="p-4 sm:p-5">
                <ErrorState message={table.error} onRetry={table.reload} />
              </div>
            ) : null}
            <p className="sr-only" role="status" aria-live="polite">
              {total} payment{total === 1 ? "" : "s"} found
            </p>

            <div className="hidden overflow-x-auto xl:block">
              <table className="w-full min-w-[68rem]">
                <caption className="sr-only">Payments</caption>
                <thead className="bg-navy-900/[0.03]">
                  <tr>
                    <th scope="col" className={th}>Payment</th>
                    <th scope="col" className={th}>Booking</th>
                    <th scope="col" className={th}>Customer</th>
                    <th scope="col" className={th}>Partner</th>
                    <th scope="col" className={th}>Method</th>
                    <th scope="col" className={th}>Amount</th>
                    <th scope="col" className={th}>Status</th>
                    <th scope="col" className={th}>Started</th>
                    <th scope="col" className={`${th} text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-900/10">
                  {rows.map((p) => (
                    <tr key={p.id} className="hover:bg-navy-900/[0.02]">
                      <td className={`${td} whitespace-nowrap`}>
                        <Link href={`/admin/payments/${p.id}`} className="font-mono text-xs font-semibold hover:text-gold-700">{p.reference}</Link>
                        <p className="text-xs text-muted">{PURPOSE_LABELS[p.purpose]}</p>
                      </td>
                      <td className={`${td} whitespace-nowrap`}>
                        <Link href={`/admin/reservations/${p.reservationId}`} className="font-mono text-xs font-semibold hover:text-gold-700">{p.bookingReference ?? `#${p.reservationId}`}</Link>
                      </td>
                      <td className={td}>
                        <Link href={`/admin/customers/${p.customerId}`} className="block max-w-[11rem] truncate font-medium hover:text-gold-700" title={p.customerName}>{p.customerName}</Link>
                        <p className="max-w-[11rem] truncate text-xs text-muted" title={p.customerEmail}>{p.customerEmail}</p>
                      </td>
                      <td className={td}>
                        <Link href={`/admin/partners/${p.partnerId}`} className="block max-w-[10rem] truncate hover:text-gold-700" title={p.partnerCompanyName}>{p.partnerCompanyName}</Link>
                      </td>
                      <td className={`${td} whitespace-nowrap`}>{METHOD_LABELS[p.method]}</td>
                      <td className={`${td} whitespace-nowrap`}><AmountCell p={p} /></td>
                      <td className={td}><StatusCell p={p} /></td>
                      <td className={`${td} whitespace-nowrap`}>{formatIsoDateTime(p.createdAt)}</td>
                      <td className={`${td} text-right`}>
                        <Link
                          href={`/admin/payments/${p.id}`}
                          aria-label={`View payment ${p.reference}`}
                          className="inline-flex h-10 items-center justify-center rounded-lg border border-navy-900/25 px-3.5 text-sm font-semibold text-navy-900 transition-colors hover:border-navy-900 hover:bg-navy-900/5"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-navy-900/10 xl:hidden">
              {rows.map((p) => (
                <li key={p.id} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/admin/payments/${p.id}`} className="font-mono text-xs font-semibold text-navy-900 hover:text-gold-700">{p.reference}</Link>
                      <p className="mt-0.5 text-xs text-muted">{PURPOSE_LABELS[p.purpose]} · {METHOD_LABELS[p.method]}</p>
                    </div>
                    <div className="text-right"><AmountCell p={p} /></div>
                  </div>
                  <p className="mt-2 truncate text-sm font-medium text-navy-900">{p.customerName}</p>
                  <p className="truncate text-xs text-muted">{p.bookingReference ?? `Booking #${p.reservationId}`} · {p.partnerCompanyName}</p>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <StatusCell p={p} />
                    <span className="text-xs text-muted">{formatIsoDateTime(p.createdAt)}</span>
                  </div>
                  <Link
                    href={`/admin/payments/${p.id}`}
                    aria-label={`View payment ${p.reference}`}
                    className="mt-3 inline-flex h-10 w-full items-center justify-center rounded-lg border border-navy-900/25 px-3.5 text-sm font-semibold text-navy-900 hover:border-navy-900 hover:bg-navy-900/5"
                  >
                    View payment
                  </Link>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageCount={pageCount} total={total} pageSize={PAGE_SIZE} onPage={setPage} />
          </div>
        )}
      </section>

      <div className="mt-6">
        <RefundHistoryPanel onChanged={refreshAll} />
      </div>
    </>
  );
}
