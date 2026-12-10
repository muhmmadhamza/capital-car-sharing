# Setup

## 1. Frontend
1. Copy `src/` into your Next.js project (replace the existing `src/`).
2. Create `.env.local` from `.env.example`:
   - `NEXT_PUBLIC_API_URL`: the backend API base including `/api`, for example `https://api.example.com/api`.
     There is deliberately no default: when it is empty every request fails with a clear message.
   - `NEXT_PUBLIC_SITE_URL`: the public address of the website.
3. `npm install` (no new packages were added), then `npm run build` and `npm start`.

## 2. Backend
Use the delivered backend project and its `PAYMENTS.md`.
- `npm run migrate` (migrations 010 and 011 add payments, refunds and earnings).
- Set the PayPal variables in the backend `.env` only (`docs/PAYMENT-CONFIGURATION.md`).
- Set `FRONTEND_URL` to the website address. PayPal sends customers back to `FRONTEND_URL/payments/return` and
  `/payments/cancelled`, and partners to `FRONTEND_URL/partner/paypal-return`. All three pages exist in this frontend.
- `CORS_ORIGIN` must allow the website address.

## 3. Connect each partner's PayPal account (admin)
Admin, then Partners, open a partner, then the **PayPal payments** card:
1. **Create onboarding link** and send it to the partner. They finish it on PayPal.
2. Enter the partner's PayPal merchant ID and press **Confirm with PayPal**. The server asks PayPal. The partner shows as
   Connected only if PayPal says the account can take payments through your platform.
Until then customers get "Online payment is not available" for that partner.

## 4. Check it works (sandbox first)
Run the backend's `npm run paypal:sandbox-check -- <SELLER_MERCHANT_ID>`, then make one sandbox payment and one refund in a
browser. This was **not** possible while building this delivery.

## 5. Running the tests (optional)
See `docs/TEST-RESULTS.md`, section "How to run". They need Node 20+, PostgreSQL and the backend.
