"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { siteConfig } from "@/config/site";
import { createKeyRing } from "@/features/payments/idempotency";
import { loadPayPal, sdkUrl, type ApplePayConfig, type PayPalButtons, type PayPalCardFields, type PayPalNamespace } from "@/features/payments/paypal-sdk";
import { formatAmount } from "@/features/payments/status";
import { errorMessage, isServiceError } from "@/services/errors";
import { payments } from "@/services/payments";
import type { PaymentMethod, PaymentOutcome, PaymentPurpose, PayPalPublicConfig } from "@/types/payment";

/** The parts of Apple's browser API used here. It exists only where Apple Pay can run. */
interface ApplePaySessionInstance {
  onvalidatemerchant: (event: { validationURL: string }) => void;
  onpaymentauthorized: (event: { payment: { token: unknown; billingContact?: unknown } }) => void;
  oncancel: () => void;
  begin: () => void;
  abort: () => void;
  completeMerchantValidation: (session: unknown) => void;
  completePayment: (status: number) => void;
}
interface ApplePaySessionStatic {
  new (version: number, request: unknown): ApplePaySessionInstance;
  STATUS_SUCCESS: number;
  STATUS_FAILURE: number;
  canMakePayments: () => boolean;
}
const applePaySession = () => (window as unknown as { ApplePaySession?: ApplePaySessionStatic }).ApplePaySession;

export interface PayPalCheckoutProps {
  reservationId: number;
  purpose: PaymentPurpose;
  amount: number;
  currency: string;
  config: PayPalPublicConfig;
  methods: PaymentMethod[];
  onBusy: (busy: boolean) => void;
  /** The server's verdict. The only source of "paid". */
  onOutcome: (outcome: PaymentOutcome) => void;
  /** Something went wrong; the caller reloads so any half-finished attempt is shown. */
  onFailure: (message: string) => void;
}

const fieldBox = "h-12 overflow-hidden rounded-lg";

export function PayPalCheckout(props: PayPalCheckoutProps) {
  const { config, methods, currency } = props;
  // SDK callbacks are registered once, so they read the latest props through a ref.
  const latest = useRef(props);
  latest.current = props;

  const keys = useMemo(() => createKeyRing(), []);
  const attempt = useRef<number | null>(null);
  const lastError = useRef<string | null>(null);
  // PayPal can report one failure twice (onError and a rejected submit); only the first one speaks.
  const reported = useRef(false);

  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [tick, setTick] = useState(0);
  const [cardReady, setCardReady] = useState(false);
  const [applePay, setApplePay] = useState<ApplePayConfig>();
  const [busy, setBusyState] = useState(false);

  const buttonBox = useRef<HTMLDivElement>(null);
  const numberBox = useRef<HTMLDivElement>(null);
  const expiryBox = useRef<HTMLDivElement>(null);
  const cvvBox = useRef<HTMLDivElement>(null);
  const cardFields = useRef<PayPalCardFields | null>(null);
  const sdkRef = useRef<PayPalNamespace | null>(null);

  const setBusy = (value: boolean) => {
    setBusyState(value);
    latest.current.onBusy(value);
  };

  function claimFailure(): boolean {
    if (reported.current) return false;
    return (reported.current = true);
  }

  function report(error: unknown, fallback: string) {
    const message = lastError.current ?? (isServiceError(error) ? errorMessage(error) : fallback);
    lastError.current = null;
    attempt.current = null;
    setBusy(false);
    latest.current.onFailure(message);
  }

  function fail(error: unknown, fallback: string) {
    if (claimFailure()) report(error, fallback);
  }

  async function createOrder(method: PaymentMethod): Promise<string> {
    const { reservationId, purpose } = latest.current;
    lastError.current = null;
    reported.current = false;
    setBusy(true);
    try {
      const started = await payments.start(reservationId, purpose, method, keys.keyFor(`${purpose}:${method}`));
      if (started.payment.status !== "pending" || !started.orderId) {
        keys.settle();
        throw new Error("That attempt is already closed. Please try again.");
      }
      attempt.current = started.payment.id;
      return started.orderId;
    } catch (e) {
      // Keep the key only when we cannot tell whether the server created the payment.
      if (!(isServiceError(e) && e.code === "network")) keys.settle();
      lastError.current = isServiceError(e) ? e.message : e instanceof Error ? e.message : null;
      throw e;
    }
  }

  async function capture(): Promise<PaymentOutcome | null> {
    if (attempt.current === null) return null;
    try {
      const outcome = await payments.capture(attempt.current);
      keys.settle();
      attempt.current = null;
      setBusy(false);
      latest.current.onOutcome(outcome);
      return outcome;
    } catch (e) {
      fail(e, "We could not confirm the payment. Check its status before paying again.");
      return null;
    }
  }

  /** The buyer closed PayPal. The server checks with PayPal before it lets the attempt go. */
  async function abandon() {
    const id = attempt.current;
    attempt.current = null;
    if (id === null) return setBusy(false);
    try {
      const outcome = await payments.cancel(id);
      keys.settle();
      setBusy(false);
      latest.current.onOutcome(outcome);
    } catch (e) {
      fail(e, "We could not cancel that attempt. Check its status below.");
    }
  }

  /** An SDK error after an order was created: free the booking if PayPal has taken nothing. */
  async function sdkError(error: unknown, fallback: string) {
    if (!claimFailure()) return;
    const id = attempt.current;
    if (id !== null) {
      attempt.current = null;
      try {
        await payments.cancel(id);
        keys.settle();
      } catch {
        /* the attempt stays visible below with its own actions */
      }
    }
    report(error, fallback);
  }

  const url = sdkUrl(config, methods, currency);

  useEffect(() => {
    let cancelled = false;
    let buttons: PayPalButtons | undefined;
    const boxes = [buttonBox, numberBox, expiryBox, cvvBox].map((r) => r.current);
    setState("loading");
    setCardReady(false);
    setApplePay(undefined);

    (async () => {
      const sdk = await loadPayPal(url);
      if (cancelled) return;
      sdkRef.current = sdk;

      if (methods.includes("paypal") && buttonBox.current) {
        // Only the PayPal button: card payments are offered below, and only when the server allows them.
        buttons = sdk.Buttons({
          fundingSource: sdk.FUNDING.PAYPAL,
          style: { layout: "vertical", color: "gold", shape: "rect", height: 48 },
          createOrder: () => createOrder("paypal"),
          onApprove: async () => void (await capture()),
          onCancel: abandon,
          onError: (e) => void sdkError(e, "PayPal could not complete the payment."),
        });
        if (buttons.isEligible?.() !== false) await buttons.render(buttonBox.current);
      }

      if (methods.includes("card") && sdk.CardFields) {
        const fields = sdk.CardFields({
          createOrder: () => createOrder("card"),
          onApprove: async () => void (await capture()),
          onError: (e) => void sdkError(e, "The card payment could not be completed."),
        });
        if (!cancelled && fields.isEligible() && numberBox.current && expiryBox.current && cvvBox.current) {
          await Promise.all([fields.NumberField().render(numberBox.current), fields.ExpiryField().render(expiryBox.current), fields.CVVField().render(cvvBox.current)]);
          cardFields.current = fields;
          if (!cancelled) setCardReady(true);
        }
      }

      // Apple Pay: the server must allow it, this browser must support it, and PayPal must call the seller eligible.
      if (methods.includes("apple_pay") && sdk.Applepay && applePaySession()?.canMakePayments()) {
        try {
          const applepayConfig = await sdk.Applepay().config();
          if (!cancelled && applepayConfig.isEligible) setApplePay(applepayConfig);
        } catch {
          /* not eligible: the button is simply not shown */
        }
      }
      if (!cancelled) setState("ready");
    })().catch(() => {
      if (!cancelled) setState("failed");
    });

    return () => {
      cancelled = true;
      cardFields.current = null;
      void buttons?.close?.().catch(() => undefined);
      boxes.forEach((box) => box?.replaceChildren());
    };
    // The callbacks above read everything else through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, tick]);

  async function payByCard() {
    reported.current = false;
    lastError.current = null;
    setBusy(true);
    try {
      await cardFields.current?.submit();
    } catch (e) {
      if (reported.current) return;
      // A failed or closed 3-D Secure check leaves an attempt behind; a rejected form does not.
      if (attempt.current !== null) await sdkError(e, "The card payment was not completed.");
      else fail(e, "Please check the card details and try again.");
    }
  }

  /** Must create the session synchronously inside the click, as Apple requires. */
  function payByApplePay() {
    const Session = applePaySession();
    const sdk = sdkRef.current;
    if (!Session || !sdk?.Applepay || !applePay) return;
    const applepay = sdk.Applepay();
    const session = new Session(4, {
      countryCode: applePay.countryCode,
      currencyCode: latest.current.currency,
      merchantCapabilities: applePay.merchantCapabilities,
      supportedNetworks: applePay.supportedNetworks,
      total: { label: siteConfig.name, type: "final", amount: latest.current.amount.toFixed(2) },
    });
    session.onvalidatemerchant = (event) => {
      applepay
        .validateMerchant({ validationUrl: event.validationURL, displayName: siteConfig.name })
        .then(({ merchantSession }) => session.completeMerchantValidation(merchantSession))
        .catch((e) => {
          session.abort();
          fail(e, "Apple Pay is not available for this site.");
        });
    };
    session.onpaymentauthorized = async (event) => {
      try {
        const orderId = await createOrder("apple_pay");
        await applepay.confirmOrder({ orderId, token: event.payment.token, billingContact: event.payment.billingContact });
      } catch (e) {
        session.completePayment(Session.STATUS_FAILURE);
        await sdkError(e, "Apple Pay could not complete the payment.");
        return;
      }
      const outcome = await capture();
      session.completePayment(outcome?.payment.status === "successful" ? Session.STATUS_SUCCESS : Session.STATUS_FAILURE);
    };
    session.oncancel = () => void abandon();
    setBusy(true);
    session.begin();
  }

  return (
    <div aria-busy={busy} className="space-y-4">
      {state === "loading" ? (
        <p role="status" className="text-sm text-muted">
          Loading secure checkout…
        </p>
      ) : null}
      {state === "failed" ? (
        <div role="alert" className="rounded-lg border border-[#B3261E]/25 bg-[#FBEAE9] p-3 text-sm text-[#8E1D17]">
          <p>PayPal checkout could not be loaded. Check your connection or any content blocker.</p>
          <Button variant="outline-navy" className="mt-2" onClick={() => setTick((t) => t + 1)}>
            Try again
          </Button>
        </div>
      ) : null}

      {applePay ? (
        <button
          type="button"
          aria-label={`Pay ${formatAmount(props.amount, currency)} with Apple Pay`}
          onClick={payByApplePay}
          disabled={busy}
          className="h-12 w-full rounded-lg disabled:opacity-60"
          style={{ WebkitAppearance: "-apple-pay-button" } as React.CSSProperties}
        />
      ) : null}

      <div ref={buttonBox} />

      {methods.includes("card") ? (
        <div className={cardReady ? "rounded-xl border border-navy-900/10 p-4" : "hidden"}>
          <p className="text-sm font-semibold text-navy-900">Debit or credit card</p>
          <p className="mb-3 text-xs text-muted">Your card details go straight to PayPal. We never see or store them.</p>
          <p className="text-xs font-medium text-muted">Card number</p>
          <div ref={numberBox} className={fieldBox} />
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-medium text-muted">Expiry date</p>
              <div ref={expiryBox} className={fieldBox} />
            </div>
            <div>
              <p className="text-xs font-medium text-muted">Security code</p>
              <div ref={cvvBox} className={fieldBox} />
            </div>
          </div>
          <Button variant="navy" className="mt-3 w-full" onClick={payByCard} disabled={busy}>
            {busy ? "Processing…" : `Pay ${formatAmount(props.amount, currency)} by card`}
          </Button>
        </div>
      ) : null}

      {config.environment === "sandbox" ? <p className="text-xs text-muted">Test mode: PayPal sandbox. No real money moves.</p> : null}
    </div>
  );
}
