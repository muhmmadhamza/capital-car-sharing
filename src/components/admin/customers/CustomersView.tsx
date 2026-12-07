"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/Avatar";
import { ListIcon, SearchIcon } from "@/components/ui/Icons";
import { SelectField } from "@/components/ui/FormControls";
import { CUSTOMER_STATUS_LABELS, customerTone } from "@/features/admin/status";
import { VERIFICATION_LABELS, verificationTone } from "@/features/verification/status";
import { PAGE_SIZE } from "@/features/admin/filters";
import { useAsync } from "@/hooks/useAsync";
import { formatIsoDate } from "@/lib/date";
import { getCustomers } from "@/services/admin/customer.service";
import type { AdminCustomerRow, CustomerStatus } from "@/types/admin";
import type { VerificationStatus } from "@/types/verification";
import { CheckCircleIcon, PauseCircleIcon } from "../AdminIcons";
import { EmptyState, ErrorState, LoadingRows, Meta, PageHeader, Pagination, RowActions, StatusPill, panel, type RowAction } from "../ui";
import { useCustomerActions } from "./useCustomerActions";

type StatusFilter = CustomerStatus | "all";
type VerificationFilter = VerificationStatus | "all";

const isStatusFilter = (v: string | null): v is CustomerStatus => v === "active" || v === "suspended";

const th = "px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-navy-700";
const td = "px-3 py-3.5 align-middle text-sm text-navy-900";

function VerificationPill({ status }: { status: VerificationStatus }) {
  return (
    <StatusPill tone={verificationTone(status)} className="!whitespace-normal">
      {VERIFICATION_LABELS[status]}
    </StatusPill>
  );
}

export function CustomersView() {
  const params = useSearchParams();
  const initial = params.get("status");

  const [search, setSearch] = useState("");
  const [term, setTerm] = useState("");
  const [status, setStatus] = useState<StatusFilter>(isStatusFilter(initial) ? initial : "all");
  const [verification, setVerification] = useState<VerificationFilter>("all");
  const [page, setPage] = useState(1);

  // Wait for a pause in typing before asking the server.
  useEffect(() => {
    const next = search.trim();
    if (next === term) return;
    const t = setTimeout(() => {
      setTerm(next);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search, term]);

  const { data, loading, error, reload } = useAsync(
    () => getCustomers({ page, limit: PAGE_SIZE, search: term, status, verificationStatus: verification }),
    [page, term, status, verification],
  );

  // A status change can empty the last page of a filtered list: step back to the new last page.
  useEffect(() => {
    if (data && data.page === page && page > 1 && data.rows.length === 0) setPage(Math.max(1, data.totalPages));
  }, [data, page]);

  const actions = useCustomerActions({ onChanged: reload });
  const rows = data?.rows ?? [];
  const filtering = term !== "" || status !== "all" || verification !== "all";
  const countFor = (s: CustomerStatus) => (data ? ` (${data.counts[s]})` : "");

  function actionsFor(c: AdminCustomerRow): { primary: RowAction; menu: RowAction[] } {
    return {
      primary: { label: "View", href: `/admin/customers/${c.id}` },
      menu: [
        ...(c.status === "active"
          ? [{ label: "Suspend", icon: PauseCircleIcon, tone: "danger" as const, onClick: () => actions.request(c, "suspend") }]
          : [
              { label: "Reactivate", icon: CheckCircleIcon, onClick: () => actions.request(c, "reactivate") },
              { label: "Activate", icon: CheckCircleIcon, onClick: () => actions.request(c, "activate") },
            ]),
        { label: "View reservations", icon: ListIcon, href: `/admin/customers/${c.id}#reservations` },
      ],
    };
  }

  return (
    <>
      <PageHeader title="Customers" description="Search customer accounts, check their verification and control who can sign in." />

      <section className={panel} aria-label="Customer list">
        <div className="grid gap-3 border-b border-navy-900/10 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-[minmax(0,1fr)_13rem_15rem]">
          <div className="sm:col-span-2 lg:col-span-1">
            <label htmlFor="customer-search" className="mb-1.5 block text-sm font-medium text-navy-900">
              Search
            </label>
            <div className="relative">
              <SearchIcon width={18} height={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="customer-search"
                type="search"
                value={search}
                maxLength={100}
                placeholder="Name, email or phone"
                autoComplete="off"
                onChange={(e) => setSearch(e.target.value)}
                className="h-11 w-full rounded-lg border border-navy-900/20 bg-white pl-10 pr-3.5 text-sm text-ink placeholder:text-muted/80 hover:border-navy-900/40 focus:border-navy-700 focus:outline-none focus:ring-2 focus:ring-gold-500/60"
              />
            </div>
          </div>
          <SelectField
            label="Account status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as StatusFilter);
              setPage(1);
            }}
          >
            <option value="all">All accounts</option>
            <option value="active">Active{countFor("active")}</option>
            <option value="suspended">Suspended{countFor("suspended")}</option>
          </SelectField>
          <SelectField
            label="Verification"
            value={verification}
            onChange={(e) => {
              setVerification(e.target.value as VerificationFilter);
              setPage(1);
            }}
          >
            <option value="all">All verification statuses</option>
            {(Object.keys(VERIFICATION_LABELS) as VerificationStatus[]).map((v) => (
              <option key={v} value={v}>
                {VERIFICATION_LABELS[v]}
              </option>
            ))}
          </SelectField>
        </div>

        {loading && !data ? (
          <div className="p-4 sm:p-5">
            <LoadingRows label="Loading customers" />
          </div>
        ) : error ? (
          <div className="p-4 sm:p-5">
            <ErrorState message={error} onRetry={reload} />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            title={filtering ? "No customers match your filters" : "No customers yet"}
            text={filtering ? "Try a different name, email or phone number, or clear the filters." : "Customer accounts will appear here once people register."}
            action={
              filtering ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setTerm("");
                    setStatus("all");
                    setVerification("all");
                    setPage(1);
                  }}
                  className="inline-flex h-11 items-center rounded-lg border border-navy-900/30 px-5 text-sm font-semibold text-navy-900 hover:border-navy-900 hover:bg-navy-900/5"
                >
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          <div aria-busy={loading} className={loading ? "opacity-60" : undefined}>
            <p className="sr-only" role="status" aria-live="polite">
              {data?.total ?? 0} customer{data?.total === 1 ? "" : "s"} found
            </p>

            {/* Wide screens: table */}
            <div className="hidden xl:block">
              <table className="w-full table-fixed">
                <caption className="sr-only">Customers</caption>
                <thead className="bg-navy-900/[0.03]">
                  <tr>
                    <th scope="col" className={`${th} w-[22%]`}>Customer</th>
                    <th scope="col" className={`${th} w-[22%]`}>Email and phone</th>
                    <th scope="col" className={`${th} w-[12%]`}>Registered</th>
                    <th scope="col" className={`${th} w-[16%]`}>Verification</th>
                    <th scope="col" className={`${th} w-[13%]`}>Account</th>
                    <th scope="col" className={`${th} w-[15%] text-right`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-900/10">
                  {rows.map((c) => {
                    const { primary, menu } = actionsFor(c);
                    return (
                      <tr key={c.id} className="hover:bg-navy-900/[0.02]">
                        <td className={td}>
                          <Link href={`/admin/customers/${c.id}`} className="flex items-center gap-2.5 font-semibold hover:text-gold-700">
                            <Avatar name={c.name} className="h-9 w-9 shrink-0 text-xs" />
                            <span className="line-clamp-2 min-w-0 break-words">{c.name}</span>
                          </Link>
                        </td>
                        <td className={td}>
                          <span className="block truncate" title={c.email}>{c.email}</span>
                          <span className="block truncate text-muted">{c.phone || "No phone"}</span>
                        </td>
                        <td className={`${td} whitespace-nowrap`}>{formatIsoDate(c.createdAt)}</td>
                        <td className={td}><VerificationPill status={c.verificationStatus} /></td>
                        <td className={td}><StatusPill tone={customerTone(c.status)}>{CUSTOMER_STATUS_LABELS[c.status]}</StatusPill></td>
                        <td className={`${td} text-right`}>
                          <div className="flex justify-end">
                            <RowActions name={c.name} primary={primary} actions={menu} />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Narrower screens: stacked cards */}
            <ul className="divide-y divide-navy-900/10 xl:hidden">
              {rows.map((c) => {
                const { primary, menu } = actionsFor(c);
                return (
                  <li key={c.id} className="p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-3">
                      <Link href={`/admin/customers/${c.id}`} className="flex min-w-0 items-center gap-3">
                        <Avatar name={c.name} className="h-11 w-11" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-navy-900">{c.name}</span>
                          <span className="block truncate text-sm text-muted">{c.email}</span>
                        </span>
                      </Link>
                      <StatusPill tone={customerTone(c.status)}>{CUSTOMER_STATUS_LABELS[c.status]}</StatusPill>
                    </div>
                    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                      <Meta label="Phone" value={c.phone || "No phone"} />
                      <Meta label="Registered" value={formatIsoDate(c.createdAt)} />
                      <Meta label="Bookings" value={String(c.reservationCount)} />
                      <Meta label="Verification" value={<VerificationPill status={c.verificationStatus} />} />
                    </dl>
                    <div className="mt-4 flex">
                      <RowActions name={c.name} primary={primary} actions={menu} />
                    </div>
                  </li>
                );
              })}
            </ul>

            <Pagination page={data?.page ?? page} pageCount={data?.totalPages ?? 1} total={data?.total ?? 0} pageSize={PAGE_SIZE} onPage={setPage} />
          </div>
        )}
      </section>

      {actions.dialogs}
    </>
  );
}
