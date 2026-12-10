# API used by the payment screens

Base: `NEXT_PUBLIC_API_URL`. Every request sends `Authorization: Bearer <token>`. Responses are
`{ success, data, meta? }`; errors are `{ success: false, message, errors? }`. Money fields are numbers.
Code: raw calls in `src/services/api/`, repositories in `src/services/*/api-repository.ts`, screens call `src/services/*`.

## Customer (role customer; someone else's booking or payment is a 404)
| Call | Used for |
|---|---|
| `GET /customers/me/reservations/:id/payment-options` | Payable amounts (advance, full, balance), methods, the public PayPal client id. All computed by the server. |
| `POST /customers/me/reservations/:id/payments` body `{purpose, method}`, header `Idempotency-Key` | Start a payment. No amount or card field is ever sent. |
| `POST /customers/me/payments/:id/capture`, `/verify`, `/cancel` | Take the money after approval, re-check with PayPal, abandon an attempt. |
| `GET /customers/me/payments`, `GET /customers/me/payments/:id` | History and details, with refunds. |

## Partner (role partner, own data only)
| Call | Used for |
|---|---|
| `GET /partners/me/earnings` | Totals per currency: gross, commission, net, unpaid, paid out. |
| `GET /partners/me/earnings/bookings`, `/bookings/:id` | Booking-wise earnings and ledger entries. |

## Admin (role admin; anything else gets 401 or 403)
| Call | Used for |
|---|---|
| `GET /admin/payments?status&method&reference&page&limit` | Transaction table; counts (a request per status, `limit=1`, read from `meta.total`); the successful payments are read page by page to add up captured and refunded amounts. `status` also accepts `refunded` and `partially_refunded`. |
| `GET /admin/payments/:id` | Payment page: customer, partner, booking totals, refunds, ledger entries, PayPal events. |
| `POST /admin/payments/:id/refunds` body `{amount?, reason}`, header `Idempotency-Key` | Refund. Amount omitted refunds everything still refundable. |
| `GET /admin/refunds?status&page&limit`, `POST /admin/refunds/:id/verify` | Refund history; re-check a pending refund with PayPal. |
| `GET /admin/earnings` | Commission and partner earnings (after refunds), per currency. |
| `GET /admin/partners/:id/paypal`, `POST .../paypal/onboarding-link`, `POST .../paypal/verify` body `{merchantId}` | Connect a partner's PayPal account. |
| `GET /admin/reservations/:id` (existing) | Now carries `payment.records`, shown on the booking page. |

## Rules the screens follow
- **Idempotency-Key**: one key per attempt, kept while the outcome is unknown (timeout, 502) so a retry cannot pay or refund twice.
- **502 / 503**: the API's own message is shown because money may or may not have moved; the screen then re-reads the server.
- **Not in the API**: text search and date filters for `/admin/payments`. The screen applies them to loaded rows (`docs/KNOWN-ISSUES.md`).
