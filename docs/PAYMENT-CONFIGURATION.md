# Payment configuration

All payment secrets live in the **backend** `.env`. The frontend holds none and never stores card numbers or security codes.

## What you need from PayPal
1. A PayPal **multiparty (marketplace) approval**, because customers pay partners and the platform takes a fee. This is a
   business approval, not a setting.
2. An app in the PayPal developer dashboard: its client id and secret go in `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET`;
   your platform merchant id and BN code go in `PAYPAL_PARTNER_MERCHANT_ID` / `PAYPAL_BN_CODE`.
3. A webhook to `https://<api-domain>/api/webhooks/paypal` (events are listed in the backend `PAYMENTS.md`, section 5). Its id goes
   in `PAYPAL_WEBHOOK_ID`.
4. **Advanced card processing** enabled by PayPal for cards (`PAYPAL_CARDS_ENABLED=true`).
5. Apple Pay is a separate enablement: `docs/APPLE-PAY.md`.
6. Each **partner** must connect a PayPal seller account (admin, Partners, PayPal payments card). Check that your partners'
   countries are supported: the backend notes say Pakistan is not on PayPal's payout list.

## Options
| Setting | Effect |
|---|---|
| `PAYMENT_DEPOSIT_PERCENT=30` | Customers can pay a 30% advance, then the remaining balance. Empty means full payment only. |
| `PAYMENT_SERVICE_FEE_RECIPIENT`, `PAYMENT_TAX_RECIPIENT` | Required when bookings carry a service fee or tax. A booking with a fee and no recipient cannot be paid. |
| `PAYMENT_REFUND_COMMISSION` | Whether platform commission is returned in proportion to refunds. |

Amounts, payable options and methods always come from the server. The browser never sends an amount.

## What the screens do and do not decide
- A payment is shown as successful only when the **server** says so after confirming with PayPal.
- A refund is shown as refunded only when the server recorded it as `successful`. A refund PayPal has not finished stays
  **Pending**; the admin can press **Check with PayPal** to ask again.
- All payments are in USD today (backend rule). Other currencies are refused by the backend.

## Content Security Policy
If your Next.js config sets a CSP it must allow PayPal's scripts, frames and requests. PayPal's documentation lists the
domains (`*.paypal.com` and `*.paypalobjects.com` for `script-src`, `frame-src`, `connect-src`, `img-src`). Check PayPal's
current CSP page and test a sandbox checkout. This was not tested here because no CSP was part of the supplied code.

## Going live
Switch `PAYPAL_ENVIRONMENT=live` with live credentials and a live webhook, and re-connect every partner in live. Sandbox and
live payments are never mixed: each payment records its environment.
