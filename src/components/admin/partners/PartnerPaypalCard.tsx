"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { FormField } from "@/components/ui/FormField";
import { isMerchantId } from "@/features/admin/payments";
import { formatIsoDateTime } from "@/features/admin/format";
import { useAsync } from "@/hooks/useAsync";
import { createPartnerPaypalLink, getPartnerPaypal, verifyPartnerPaypal } from "@/services/admin/payment.service";
import { errorMessage } from "@/services/errors";
import { AdminCard } from "../controls";
import { ErrorState, LoadingRows, Meta, StatusPill, useAdminToast } from "../ui";

/**
 * Connects a partner's PayPal seller account. Customers can only pay a partner whose account PayPal has confirmed.
 * 1. Create an onboarding link and send it to the partner. 2. The partner finishes it in PayPal and gives you their
 * merchant ID. 3. Verify it here: the server asks PayPal and records the result; this screen never decides it.
 */
export function PartnerPaypalCard({ partnerId }: { partnerId: number }) {
  const notify = useAdminToast();
  const { data: account, loading, error, reload } = useAsync(() => getPartnerPaypal(partnerId), [partnerId]);
  const [link, setLink] = useState<string>();
  const [merchantId, setMerchantId] = useState("");
  const [busy, setBusy] = useState<"link" | "verify">();
  const [formError, setFormError] = useState<string>();

  async function makeLink() {
    setBusy("link");
    setFormError(undefined);
    try {
      setLink(await createPartnerPaypalLink(partnerId));
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(undefined);
    }
  }

  async function verify() {
    const id = merchantId.trim();
    if (!isMerchantId(id)) {
      setFormError("Enter the PayPal merchant ID: 8 to 32 capital letters and digits.");
      return;
    }
    setBusy("verify");
    setFormError(undefined);
    try {
      const result = await verifyPartnerPaypal(partnerId, id);
      notify(result.ready ? "PayPal confirmed this account. Customers can now pay this partner." : "PayPal knows this account, but it cannot take payments yet.", result.ready ? "success" : "error");
      setMerchantId("");
      reload();
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <AdminCard id="paypal" title="PayPal payments" description="Customers can pay this partner online only after PayPal has confirmed their seller account." className="mt-6 scroll-mt-24">
      {loading && !account ? (
        <LoadingRows label="Loading PayPal account" rows={2} />
      ) : error && !account ? (
        <ErrorState message={error} onRetry={reload} />
      ) : (
        <div className="space-y-6">
          <dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            <Meta
              label="Status"
              value={
                account?.ready ? <StatusPill tone="success">Connected</StatusPill> : account ? <StatusPill tone="gold">Not ready for payments</StatusPill> : <StatusPill tone="navy">Not connected</StatusPill>
              }
            />
            <Meta label="Merchant ID" value={account?.merchantId ? <span className="break-all font-mono text-xs">{account.merchantId}</span> : "—"} />
            <Meta label="Cards" value={account ? (account.cardEnabled ? "Enabled" : "Not enabled") : "—"} />
            <Meta label="Apple Pay" value={account ? (account.applePayEnabled ? "Enabled" : "Not enabled") : "—"} />
            <Meta label="Confirmed with PayPal" value={account?.verifiedAt ? formatIsoDateTime(account.verifiedAt) : "—"} />
            <Meta label="Environment" value={account?.environment ?? "—"} />
          </dl>

          <div className="grid gap-6 border-t border-navy-900/10 pt-6 lg:grid-cols-2">
            <div>
              <h3 className="text-sm font-semibold text-navy-900">1. Send the partner an onboarding link</h3>
              <p className="mt-1 text-sm text-muted">The partner signs in to PayPal and agrees to take payments through the platform.</p>
              <div className="mt-3">
                <Button variant="outline-navy" onClick={makeLink} disabled={busy !== undefined}>
                  {busy === "link" ? "Creating…" : "Create onboarding link"}
                </Button>
              </div>
              {link ? (
                <p className="mt-3 break-all text-sm">
                  <a href={link} target="_blank" rel="noopener noreferrer" className="font-semibold text-navy-900 underline hover:text-gold-700">
                    Open the PayPal onboarding page
                  </a>
                  <span className="block text-xs text-muted">Send this link to the partner. It is for them to complete, not you.</span>
                </p>
              ) : null}
            </div>

            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void verify();
              }}
            >
              <h3 className="text-sm font-semibold text-navy-900">2. Confirm the connected account</h3>
              <p className="mt-1 text-sm text-muted">After the partner finishes, enter their PayPal merchant ID. The server checks it with PayPal.</p>
              <div className="mt-3">
                <FormField label="PayPal merchant ID" autoComplete="off" value={merchantId} onChange={(e) => setMerchantId(e.target.value.toUpperCase())} disabled={busy !== undefined} />
              </div>
              <div className="mt-3">
                <Button type="submit" variant="navy" disabled={busy !== undefined}>
                  {busy === "verify" ? "Checking with PayPal…" : "Confirm with PayPal"}
                </Button>
              </div>
            </form>
          </div>

          {formError ? (
            <p role="alert" className="rounded-xl border border-[#B3261E]/25 bg-[#FBEAE9] p-3 text-sm font-medium text-[#8E1D17]">
              {formError}
            </p>
          ) : null}
        </div>
      )}
    </AdminCard>
  );
}
