# Known issues and limits

1. **Nothing was tried with real PayPal.** See `TEST-RESULTS.md`. Run the backend's `paypal:sandbox-check`, then one sandbox
   payment and refund in a browser, before relying on it. Apple Pay and card fields are untested.
2. **The payments list has no search or date filter in the API.** Status, method and an exact reference filter on the server.
   The search box and the date range are applied in the browser to the payments loaded for the chosen status and method
   (newest 2,000 at most; the screen says when it is searching only part of them). Dates use the UTC day, as times are shown.
   Fix: add `search`, `from` and `to` to `GET /admin/payments`.
3. **Captured and refunded amounts are added up in the browser** from the successful payments (newest 2,000). If there are more,
   the screen says the two totals are incomplete. Commission and partner earnings come from the ledger and are complete.
   Fix: a totals endpoint.
4. **"Successful" includes refunded payments** (a refund is a state of a successful payment). The card says how many of them are refunded.
5. **"Available" earnings does not mean withdrawable.** PayPal pays the partner when the customer pays. Available is money from
   completed bookings; pending is everything else, including cancelled bookings not yet refunded. Confirm this is what you want.
6. **Partner countries.** The backend notes say Pakistan is not on PayPal's payout list. Check your partners' countries.
7. **No payout history**, because the backend has no payouts. Not shown.
8. **USD only.** The backend refuses other currencies.
9. **A refund whose result is unknown** (timeout or 502) keeps its Idempotency-Key while the dialog is open. If the dialog is
   closed, check the refund history or press **Check with PayPal** before trying again; the server allows only one open refund
   per payment and never refunds more than was captured.
10. **PayPal approvals** (multiparty, cards, Apple Pay), the Apple Pay domain file and domain registration, and a CSP that allows PayPal are
    yours to do (`PAYMENT-CONFIGURATION.md`, `APPLE-PAY.md`).
11. **Reconstructed build files.** `build-support/` is not your project's configuration. Run `npm run build` and lint in your own project.
12. **Not built, as instructed:** Notification Management. Disputes and reversals are flagged by the backend (`needsReview`) and shown,
    but there is no screen to resolve them.
13. The main admin dashboard has no payment widget; payments are reached from the Payments menu entry.
