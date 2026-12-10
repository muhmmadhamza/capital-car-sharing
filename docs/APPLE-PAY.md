# Apple Pay: domain and eligibility

**Apple Pay has not been tested.** The button is hidden unless **all** of these are true, so by default it is not shown.

## What must be true
1. Backend: `PAYPAL_APPLE_PAY_ENABLED=true`, and PayPal reports the partner's `APPLE_PAY` capability as ACTIVE (the backend
   then lists `apple_pay` among the payment methods).
2. PayPal has approved your platform for Apple Pay and the partner's country is supported (see the backend `PAYMENTS.md`).
3. Browser: Apple Pay is available (`ApplePaySession.canMakePayments()`; Safari on iOS or macOS) and PayPal's SDK reports
   `paypal.Applepay().config().isEligible`.

## Domain association file (your website host does this, not the backend)
1. Download the domain association file from your PayPal developer dashboard (Apple Pay settings).
2. Host it, with no file extension, at
   `https://<your-domain>/.well-known/apple-developer-merchantid-domain-association`
   - HTTPS only, no redirects, status 200.
   - In Next.js put the file at `public/.well-known/apple-developer-merchantid-domain-association`.
   - Serve it as `application/octet-stream`, for example in `next.config`:
     ```js
     async headers() {
       return [{ source: "/.well-known/apple-developer-merchantid-domain-association",
                 headers: [{ key: "Content-Type", value: "application/octet-stream" }] }];
     }
     ```
3. Register the domain with PayPal (`POST /v1/customer/wallet-domains`, `provider_type: APPLE_PAY`, with a
   `PayPal-Auth-Assertion` for the seller). Neither this frontend nor the backend does this for you.
4. Test in PayPal's sandbox on your real domain with a real Apple device before telling anyone Apple Pay works.

The domain file is not included in this ZIP: it is issued per account and domain.
