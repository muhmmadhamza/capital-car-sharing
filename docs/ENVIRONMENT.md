# Environment variable names

Values go in `.env` files that are never committed. Nothing below is a secret in the frontend.

## Frontend (`.env.local`)
| Name | Purpose |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base, including `/api`. Required. |
| `NEXT_PUBLIC_SITE_URL` | Public website address (links, metadata). Defaults to `http://localhost:3000` if unset. |

The PayPal client id is **not** a frontend variable: the backend returns it (a public value) with the payment options, so
the same build works in sandbox and live.

## Backend (`.env`, backend only, never in frontend code)
| Name | Purpose |
|---|---|
| `PAYPAL_ENVIRONMENT` | `sandbox` or `live`. Payments stay OFF unless the first four PayPal values are set. |
| `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET` | The platform's PayPal app credentials. |
| `PAYPAL_PARTNER_MERCHANT_ID`, `PAYPAL_BN_CODE` | From PayPal after multiparty (marketplace) approval. |
| `PAYPAL_WEBHOOK_ID` | From the PayPal webhook you create (see backend `PAYMENTS.md` section 5). |
| `PAYPAL_CARDS_ENABLED` | `true` only after PayPal enabled advanced card processing. |
| `PAYPAL_APPLE_PAY_ENABLED` | `true` only after the Apple Pay prerequisites (`docs/APPLE-PAY.md`). |
| `PAYMENT_DEPOSIT_PERCENT` | Advance payment percentage. Empty means no advance payment. |
| `PAYMENT_SERVICE_FEE_RECIPIENT`, `PAYMENT_TAX_RECIPIENT` | `platform` or `partner`, needed if bookings carry a service fee or tax. |
| `PAYMENT_REFUND_COMMISSION` | `true` (default) returns commission in proportion to refunds. |
| `PAYMENT_RATE_LIMIT_MAX` | Rate limit for payment requests. |
| `FRONTEND_URL`, `CORS_ORIGIN` | Website address; return pages and CORS. |
