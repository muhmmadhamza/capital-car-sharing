# Test results (actual, from this delivery)

Environment: Linux sandbox, Node 22, Next.js 15.5.9, PostgreSQL 16 (real), the delivered backend (unchanged) running on
real HTTP. **PayPal was simulated by the backend's own test harness (network layer); no real PayPal call was made.**

## Summary
| Check | Result |
|---|---|
| TypeScript check (`tsc --noEmit`) | Passed |
| Frontend production build (`next build`) | Passed, 41 pages generated, no type errors |
| Frontend unit tests (refund rules, filters, money, merchant id) | 19 of 19 passed |
| Admin repository against the real backend and PostgreSQL | 14 of 14 passed |
| Admin screens rendered (jsdom) and driven against the real backend | 14 of 14 passed |
| PayPal seller connection card against the real backend | 3 of 3 passed |
| Customer payments, partner earnings, admin booking data (frontend repositories, real backend) | 6 of 6 passed |
| Backend payment unit tests (existing) | 9 of 9 passed |
| Backend payment integration tests (existing) | 150 of 150 passed |

Frontend tests: **56 of 56 passed.**

## What the tests cover
- **Dashboard numbers**: counts per status and captured, refunded, commission and partner earnings equal what is in PostgreSQL;
  they change after refunds.
- **Transaction table**: status and method filters (server), search by reference, booking, customer name and email, partner,
  and PayPal ids; date range; empty, loading and error states; paging.
- **Payment page**: customer, partner, booking totals, refund history, earnings ledger; not-found for an unknown or malformed id.
- **Refunds**: reason required; amount never above what is refundable (checked in the screen and again by the server);
  only successful payments; partial then full refund; a replay with the same Idempotency-Key refunds once; a second refund
  while one is pending is refused; a pending refund stays pending until PayPal confirms (Check with PayPal); a PayPal
  rejection leaves the payment unchanged and is shown to the admin; the database was read after each action.
- **Authorization and ownership**: customer, partner and signed-out users cannot use the admin payment endpoints; a customer
  cannot read, capture or cancel another customer's payment or see their booking's options.
- **Customer payments (Part 1 code)**: advance payment (amounts from the server), replay of the same key, capture confirmed by
  the server, remaining balance afterwards, balance by card, full payment, history in every state, cancel.
- **Partner earnings**: totals and booking-wise figures equal the ledger.
- **PayPal seller connection**: connected state, creating the link, bad merchant id (nothing sent), a merchant id from another
  onboarding (refused by the server), the correct one (connected, recorded in the database).
- **Existing bookings**: the admin booking list and a booking's payment records load through the existing repository.

## NOT tested (be clear about this)
- **Any real PayPal call**: no sandbox or live payment, refund, webhook or onboarding. No credentials or merchant approval were
  available. Whether PayPal accepts the requests the backend sends is unproven.
- **Real card fields and 3-D Secure**, and **Apple Pay** (no domain, device or approval). Apple Pay stays hidden unless every condition holds.
- **A real browser**: a browser could not be installed here, so screens were rendered in jsdom. Real layout, phone widths,
  the PayPal buttons and hosted card fields, scrolling and keyboard use were not checked. The 55 browser tests quoted for Part 1 were not
  available and were not re-run.
- **Lint** was not run.
- **Content Security Policy**, **non-USD currencies**, **more than 2,000 payments**, and **payouts** (do not exist).
- Your own `package.json`, Tailwind config and `next.config`, which were not supplied: run `npm run build` in your project.

## How to run (optional)
1. In `build-support/`: `npm install`. Link or copy `../src` so that `build-support/src` exists (`ln -s ../src src`).
2. Run PostgreSQL, migrate the backend (`npm run migrate`), copy `test-fixtures/e2e-server.js` into the backend's `scripts/`.
3. `BACKEND_DIR=/path/to/backend ./run-all-tests.sh`. The live tests start the backend on ports 5055/5056 with PayPal simulated,
   and read the database with `su postgres -c psql` (Linux; adjust `sql()` in the tests elsewhere).
4. The unit tests alone need nothing: `npx vitest run tests/admin-payments.test.ts`.
