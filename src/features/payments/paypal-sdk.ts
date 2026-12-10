/**
 * Loads PayPal's browser SDK. Card numbers and CVV are typed into PayPal's own iframes, so they never pass through
 * this app. Only the public client id and the seller's merchant id (both sent by our API) go into the script URL.
 */
import type { PaymentMethod, PayPalPublicConfig } from "@/types/payment";

export interface PayPalButtonsOptions {
  fundingSource?: string;
  style?: Record<string, string | number | boolean>;
  createOrder: () => Promise<string>;
  onApprove: () => Promise<void>;
  onCancel: () => Promise<void>;
  onError: (error: unknown) => void;
}
export interface PayPalButtons {
  isEligible?: () => boolean;
  render: (container: HTMLElement) => Promise<void>;
  close?: () => Promise<void>;
}
export interface PayPalCardField {
  render: (container: HTMLElement) => Promise<void>;
}
export interface PayPalCardFields {
  isEligible: () => boolean;
  NumberField: () => PayPalCardField;
  ExpiryField: () => PayPalCardField;
  CVVField: () => PayPalCardField;
  submit: () => Promise<void>;
}
export interface ApplePayConfig {
  isEligible: boolean;
  countryCode: string;
  merchantCapabilities: string[];
  supportedNetworks: string[];
}
export interface PayPalApplepay {
  config: () => Promise<ApplePayConfig>;
  validateMerchant: (input: { validationUrl: string; displayName?: string }) => Promise<{ merchantSession: unknown }>;
  confirmOrder: (input: { orderId: string; token: unknown; billingContact?: unknown }) => Promise<unknown>;
}
export interface PayPalNamespace {
  FUNDING: { PAYPAL: string };
  Buttons: (options: PayPalButtonsOptions) => PayPalButtons;
  CardFields?: (options: Pick<PayPalButtonsOptions, "createOrder" | "onApprove" | "onError">) => PayPalCardFields;
  Applepay?: () => PayPalApplepay;
}

const COMPONENTS: Record<PaymentMethod, string> = { paypal: "buttons", card: "card-fields", apple_pay: "applepay" };

export function sdkUrl(config: PayPalPublicConfig, methods: PaymentMethod[], currency: string): string {
  const query = new URLSearchParams({
    "client-id": config.clientId,
    "merchant-id": config.merchantId,
    currency,
    intent: "capture",
    components: methods.map((m) => COMPONENTS[m]).join(","),
  });
  return `https://www.paypal.com/sdk/js?${query}`;
}

const loaded = new Map<string, Promise<PayPalNamespace>>();

/** Each seller needs its own SDK instance, so every distinct URL gets its own global name. */
export function loadPayPal(url: string): Promise<PayPalNamespace> {
  let pending = loaded.get(url);
  if (!pending) {
    const namespace = `paypal_ccs_${loaded.size}`;
    pending = new Promise<PayPalNamespace>((resolve, reject) => {
      const script = document.createElement("script");
      const fail = () => {
        loaded.delete(url);
        script.remove();
        reject(new Error("PayPal could not be loaded"));
      };
      script.src = url;
      script.async = true;
      script.dataset.namespace = namespace;
      script.onload = () => {
        const sdk = (window as unknown as Record<string, PayPalNamespace | undefined>)[namespace];
        if (sdk) resolve(sdk);
        else fail();
      };
      script.onerror = fail;
      document.head.appendChild(script);
    });
    loaded.set(url, pending);
  }
  return pending;
}
