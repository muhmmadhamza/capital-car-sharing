"use client";

import { useState } from "react";
import { REFUND_STATUS_LABELS } from "@/features/admin/payments";
import { useAsync } from "@/hooks/useAsync";
import { listRefunds } from "@/services/admin/payment.service";
import type { AdminRefund } from "@/types/payment";
import { FilterSelect } from "../controls";
import { EmptyState, ErrorState, LoadingRows, Pagination, panel } from "../ui";
import { RefundList } from "./RefundList";

const PAGE = 10;
const STATUS_OPTIONS = (Object.keys(REFUND_STATUS_LABELS) as AdminRefund["status"][]).map((s) => ({ value: s, label: REFUND_STATUS_LABELS[s] }));

/** Every refund across all payments, newest first, with a status filter. Paging and filtering run on the server. */
export function RefundHistoryPanel({ onChanged }: { onChanged?: () => void }) {
  const [status, setStatus] = useState<AdminRefund["status"] | "all">("all");
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(() => listRefunds({ status: status === "all" ? undefined : status, page, limit: PAGE }), [status, page]);

  return (
    <section className={panel} aria-label="Refund history">
      <div className="flex flex-col gap-3 border-b border-navy-900/10 p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
        <div>
          <h2 className="text-lg font-semibold text-navy-900">Refund history</h2>
          <p className="mt-0.5 text-sm text-muted">Every refund as recorded by the server, including ones made directly in PayPal.</p>
        </div>
        <div className="sm:w-56">
          <FilterSelect
            label="Refund status"
            value={status}
            allLabel="All refunds"
            options={STATUS_OPTIONS}
            onChange={(v) => {
              setStatus(v === "pending" || v === "successful" || v === "failed" ? v : "all");
              setPage(1);
            }}
          />
        </div>
      </div>
      {loading && !data ? (
        <div className="p-4 sm:p-5">
          <LoadingRows label="Loading refunds" rows={3} />
        </div>
      ) : error && !data ? (
        <div className="p-4 sm:p-5">
          <ErrorState message={error} onRetry={reload} />
        </div>
      ) : !data || data.refunds.length === 0 ? (
        <EmptyState title={status === "all" ? "No refunds yet" : "No refunds with this status"} text="Refunds appear here after one is made from a payment's page." />
      ) : (
        <div aria-busy={loading} className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          <div className="p-4 sm:p-5">
            <RefundList
              refunds={data.refunds}
              showPayment
              onChanged={() => {
                reload();
                onChanged?.();
              }}
            />
          </div>
          <Pagination page={page} pageCount={Math.max(1, data.totalPages)} total={data.total} pageSize={PAGE} onPage={setPage} />
        </div>
      )}
    </section>
  );
}
