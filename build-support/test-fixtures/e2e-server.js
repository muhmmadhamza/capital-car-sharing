// Payment integration test: the REAL app over HTTP and the REAL database. PayPal is SIMULATED at the network layer
// (nock) inside this test only, so it proves how this backend behaves, NOT that PayPal accepts the requests.
// For real PayPal sandbox calls use scripts/paypal-sandbox-check.js.
//   npm run migrate  ->  npm run test:payments      (creates pay-test-*@example.test data and removes it again)
require('dotenv').config();
Object.assign(process.env, {
  PAYPAL_ENVIRONMENT: 'sandbox', PAYPAL_CLIENT_ID: 'test-client', PAYPAL_CLIENT_SECRET: 'test-secret',
  PAYPAL_PARTNER_MERCHANT_ID: 'PARTNERTEST01', PAYPAL_BN_CODE: 'test-bn', PAYPAL_WEBHOOK_ID: 'WH-TEST',
  PAYPAL_CARDS_ENABLED: 'true', PAYMENT_REFUND_COMMISSION: 'true', PAYPAL_APPLE_PAY_ENABLED: 'false', PAYMENT_DEPOSIT_PERCENT: '30',
  PAYMENT_SERVICE_FEE_RECIPIENT: '', PAYMENT_TAX_RECIPIENT: '', PAYMENT_RATE_LIMIT_MAX: '100000', API_RATE_LIMIT_MAX: '100000',
});
const config = require('../src/config/env');
if (config.isProduction) {
  console.error('Refusing to run the payment tests with NODE_ENV=production.');
  process.exit(1);
}
const nock = require('nock');
const app = require('../src/app');
const { query, pool } = require('../src/database/pool');
const { signToken } = require('../src/utils/token');

// ------------------------------------------------------------------------------------- simulated PayPal
const SANDBOX = 'https://api-m.sandbox.paypal.com';
const fake = { refunds: new Map(), refundByRequestId: new Map(), refundCalls: [], refundMode: 'COMPLETED', orders: new Map(), byRequestId: new Map(), creates: [], captures: [], captureMode: 'COMPLETED', createMode: null, signature: 'SUCCESS', verifyBodies: [], seller: null, seq: 0 };
const money = (v) => ({ currency_code: v.currency_code, value: v.value });
const orderJson = (o) => ({
  id: o.id, status: o.status, intent: 'CAPTURE',
  ...(o.paymentSource ? { payment_source: o.paymentSource } : {}),
  purchase_units: [{
    reference_id: o.unit.reference_id, custom_id: o.unit.custom_id, amount: money(o.unit.amount), payee: o.unit.payee,
    ...(o.capture ? { payments: { captures: [o.capture] } } : {}),
  }],
  links: [{ href: `https://www.sandbox.paypal.com/checkoutnow?token=${o.id}`, rel: 'payer-action', method: 'GET' }],
});
const error = (issue) => ({ name: 'UNPROCESSABLE_ENTITY', message: 'simulated', debug_id: 'dbg1', details: [{ issue }] });
const addCapture = (o, status) => {
  o.capture = { id: `CAP${o.id}`, status, amount: money(o.unit.amount), custom_id: o.unit.custom_id, final_capture: true, create_time: new Date().toISOString() };
  o.status = 'COMPLETED';
};
function installPayPal() {
  const api = nock(SANDBOX).persist();
  api.post('/v1/oauth2/token').reply(200, { access_token: 't', token_type: 'Bearer', expires_in: 3600 });
  api.post('/v2/checkout/orders').reply(function reply(_uri, body) {
    fake.creates.push({ body, headers: this.req.headers });
    if (fake.createMode === 'timeout') return [503, { name: 'SERVICE_UNAVAILABLE' }];
    if (fake.createMode === 'reject') return [422, error('PAYEE_ACCOUNT_RESTRICTED')];
    const requestId = String(this.req.headers['paypal-request-id']);
    if (!fake.byRequestId.has(requestId)) {
      const o = { id: `ORDER${(fake.seq += 1)}${Date.now()}`, status: 'CREATED', unit: body.purchase_units[0] };
      fake.orders.set(o.id, o);
      fake.byRequestId.set(requestId, o);
    }
    return [201, orderJson(fake.byRequestId.get(requestId))];
  });
  api.get(/\/v2\/checkout\/orders\/[^/]+$/).reply((uri) => {
    const o = fake.orders.get(uri.split('?')[0].split('/').pop());
    return o ? [200, orderJson(o)] : [404, { name: 'RESOURCE_NOT_FOUND' }];
  });
  api.post(/\/v2\/checkout\/orders\/[^/]+\/capture$/).reply(function reply(uri) {
    const o = fake.orders.get(uri.split('/')[4]);
    fake.captures.push({ headers: this.req.headers });
    if (o.status !== 'APPROVED') return [422, error('ORDER_NOT_APPROVED')];
    if (fake.captureMode === 'INSTRUMENT_DECLINED') return [422, error('INSTRUMENT_DECLINED')];
    if (fake.captureMode === 'lost-response') { addCapture(o, 'COMPLETED'); return [500, { name: 'INTERNAL_SERVER_ERROR' }]; }
    addCapture(o, fake.captureMode);
    return [201, orderJson(o)];
  });
  api.post(/\/v2\/payments\/captures\/[^/]+\/refund$/).reply(function reply(uri, body) {
    fake.refundCalls.push({ body, headers: this.req.headers });
    const order = [...fake.orders.values()].find((o) => o.capture && o.capture.id === uri.split('/')[4]);
    if (!order) return [404, { name: 'RESOURCE_NOT_FOUND' }];
    if (fake.refundMode === 'timeout') return [503, { name: 'SERVICE_UNAVAILABLE' }];
    if (fake.refundMode === 'reject') return [422, error('CAPTURE_FULLY_REFUNDED')];
    const requestId = String(this.req.headers['paypal-request-id']);
    if (!fake.refundByRequestId.has(requestId)) {
      const rf = { id: `RF${(fake.seq += 1)}${Date.now()}`, status: fake.refundMode, amount: body.amount, invoice_id: body.invoice_id, custom_id: body.custom_id, order };
      fake.refunds.set(rf.id, rf);
      fake.refundByRequestId.set(requestId, rf);
      if (rf.status === 'COMPLETED') markRefunded(order, rf);
    }
    return [201, refundJson(fake.refundByRequestId.get(requestId))];
  });
  api.get(/\/v2\/payments\/refunds\/[^/]+$/).reply((uri) => {
    const rf = fake.refunds.get(uri.split('/').pop());
    return rf ? [200, refundJson(rf)] : [404, { name: 'RESOURCE_NOT_FOUND' }];
  });
  api.post('/v1/notifications/verify-webhook-signature').reply((_uri, body) => {
    fake.verifyBodies.push(body);
    return [200, { verification_status: fake.signature }];
  });
  api.get(/\/v1\/customer\/partners\/PARTNERTEST01\/merchant-integrations\/.+/).reply(() => (fake.seller ? [200, fake.seller] : [404, {}]));
  api.post('/v2/customer/partner-referrals').reply(201, { links: [{ rel: 'action_url', href: 'https://www.sandbox.paypal.com/onboard/x' }] });
}
const refundJson = ({ order, ...rf }) => ({ ...rf, create_time: new Date().toISOString(), update_time: new Date().toISOString() });
const markRefunded = (order, rf) => {
  order.refundedCents = (order.refundedCents || 0) + Math.round(Number(rf.amount.value) * 100);
  order.capture.status = order.refundedCents >= Math.round(Number(order.capture.amount.value) * 100) ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
};
const approve = (orderId, paymentSource) => Object.assign(fake.orders.get(orderId), { status: 'APPROVED', paymentSource });

// ------------------------------------------------------------------------------------- helpers
let passed = 0;
const failures = [];
const check = (name, ok, detail) => {
  if (ok) { passed += 1; console.log(`  PASS  ${name}`); } else { failures.push(name); console.log(`  FAIL  ${name} ${detail ? JSON.stringify(detail) : ''}`); }
};
const section = (t) => console.log(`\n${t}`);
let base;
async function api(method, path, { user, body, headers = {}, raw } = {}) {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(user ? { Authorization: `Bearer ${signToken(user)}` } : {}), ...(body || raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: raw !== undefined ? raw : body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json, data: json && json.data };
}
let keys = 0;
const key = () => `test-key-${Date.now()}-${(keys += 1)}`.padEnd(20, '0');
const start = (user, reservationId, purpose, method = 'paypal', idem = key()) =>
  api('POST', `/customers/me/reservations/${reservationId}/payments`, { user, body: { purpose, method }, headers: { 'Idempotency-Key': idem } });
const act = (user, id, what) => api('POST', `/customers/me/payments/${id}/${what}`, { user });
const row = async (id) => (await query('SELECT * FROM payments WHERE id = $1', [id])).rows[0];

const sigHeaders = {
  'paypal-auth-algo': 'SHA256withRSA', 'paypal-cert-url': `${SANDBOX}/cert`, 'paypal-transmission-id': 'tx-1',
  'paypal-transmission-sig': 'sig', 'paypal-transmission-time': new Date().toISOString(),
};
const webhook = (event, headers = sigHeaders) => api('POST', '/webhooks/paypal', { raw: JSON.stringify(event), headers });
const captureEvent = (id, type, orderId) => ({ id, event_type: type, resource: { id: `CAP${orderId}`, supplementary_data: { related_ids: { order_id: orderId } } } });

async function cleanup() {
  await query(`DELETE FROM payment_webhook_events WHERE event_id LIKE 'EVT-TEST-%'`);
  const ids = (await query(`SELECT id FROM users WHERE email LIKE 'pay-test-%@example.test'`)).rows.map((u) => u.id);
  if (!ids.length) return;
  await query('DELETE FROM partner_earnings WHERE reservation_id IN (SELECT id FROM reservations WHERE customer_id = ANY($1::int[]))', [ids]);
  await query('DELETE FROM refunds WHERE customer_id = ANY($1::int[])', [ids]);
  await query('DELETE FROM payments WHERE customer_id = ANY($1::int[])', [ids]);
  await query('DELETE FROM reservations WHERE customer_id = ANY($1::int[])', [ids]);
  await query('DELETE FROM cars WHERE partner_id IN (SELECT id FROM partners WHERE user_id = ANY($1::int[]))', [ids]);
  await query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
}
const makeUser = async (slug, role) =>
  (await query(`INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, 'x', $3) RETURNING id, name, email, role`, [`Pay ${slug}`, `pay-test-${slug}@example.test`, role])).rows[0];


// ------------------------------------------------------------------------------------- E2E fixture server (test only)
// Boots the REAL app on the REAL database with PayPal simulated by nock, seeds payments in every state, and keeps running
// so the frontend can be tested against it. A tiny control server (port 5056) flips the simulated PayPal's behaviour.
const http = require('http');
const fs = require('fs');
async function serve() {
  await cleanup();
  installPayPal();
  nock.disableNetConnect();
  nock.enableNetConnect('127.0.0.1');
  const server = app.listen(5055, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  base = 'http://127.0.0.1:5055';

  const customer = await makeUser('c1', 'customer');
  const other = await makeUser('c2', 'customer');
  await query(`UPDATE users SET name = 'Ayesha Khan', email = 'pay-test-ayesha@example.test' WHERE id = $1`, [customer.id]);
  await query(`UPDATE users SET name = 'Bilal Ahmed' WHERE id = $1`, [other.id]);
  customer.email = 'pay-test-ayesha@example.test';
  const admin = await makeUser('admin', 'admin');
  const partnerUser = await makeUser('p1', 'partner');
  const partner = (await query(`INSERT INTO partners (user_id, company_name, status) VALUES ($1, 'Lahore Rentals', 'active') RETURNING id`, [partnerUser.id])).rows[0];
  const car = (await query(`INSERT INTO cars (partner_id, make, model, year, type, seats, doors, transmission, fuel_type, daily_price, location, status, approval_status)
    VALUES ($1, 'Toyota', 'Corolla', 2022, 'Sedan', 5, 4, 'Automatic', 'Petrol', 100, 'Lahore', 'active', 'approved') RETURNING id`, [partner.id])).rows[0];
  let day = 400;
  const booking = async (owner, total = 200, status = 'confirmed') => {
    day += 3;
    return (await query(
      `INSERT INTO reservations (customer_id, partner_id, car_id, pickup_location, pickup_date, pickup_time, return_date, return_time, status,
         daily_price, rental_days, subtotal_amount, service_fee_amount, total_price, commission_percent, commission_amount, currency)
       VALUES ($1, $2, $3, 'Lahore', CURRENT_DATE + $4::int, '10:00', CURRENT_DATE + $4::int + 1, '10:00', $5, 100, 1, $6::numeric, 0, $6::numeric, 15, $6::numeric * 0.15, 'USD') RETURNING id`,
      [owner.id, partner.id, car.id, day, status, total]
    )).rows[0].id;
  };
  await api('POST', `/admin/partners/${partner.id}/paypal/onboarding-link`, { user: admin });
  fake.seller = {
    merchant_id: 'SELLERTEST001', tracking_id: `ccs-sandbox-partner-${partner.id}`, payments_receivable: true, primary_email_confirmed: true,
    oauth_integrations: [{ oauth_third_party: [{ partner_client_id: 'test-client', scopes: ['payment'] }] }],
    capabilities: [{ name: 'CUSTOM_CARD_PROCESSING', status: 'ACTIVE' }],
  };
  await api('POST', `/admin/partners/${partner.id}/paypal/verify`, { user: admin, body: { merchantId: 'SELLERTEST001' } });

  const pay = async (owner, reservationId, purpose, method = 'paypal') => {
    const res = await start(owner, reservationId, purpose, method);
    const p = res.data.payment;
    approve(p.gatewayOrderId, method === 'card' ? { card: {} } : { paypal: {} });
    const cap = await act(owner, p.id, 'capture');
    return { id: p.id, status: cap.status, state: cap.data && cap.data.payment && cap.data.payment.status };
  };
  const adminRefund = (id, body) => api('POST', `/admin/payments/${id}/refunds`, { user: admin, body, headers: { 'Idempotency-Key': key() } });

  const out = { base, tokens: {}, ids: {} };
  out.tokens = { admin: signToken(admin), customer: signToken(customer), partner: signToken(partnerUser), other: signToken(other) };
  out.users = { admin: admin.id, customer: customer.id, other: other.id, partnerUser: partnerUser.id, partner: partner.id };

  const bA = await booking(customer, 200);        // full PayPal, then partial refund
  const bB = await booking(customer, 300);        // deposit by card, successful, untouched
  const bC = await booking(other, 150);           // pending (started, not paid)
  const bD = await booking(other, 120);           // declined -> failed
  const bE = await booking(customer, 100);        // paid then fully refunded
  const bF = await booking(other, 80);            // paid, refund pending at PayPal
  const bG = await booking(customer, 90);         // cancelled by the customer before paying
  out.reservations = { A: bA, B: bB, C: bC, D: bD, E: bE, F: bF, G: bG };

  out.ids.A = (await pay(customer, bA, 'full')).id;
  out.ids.B = (await pay(customer, bB, 'deposit', 'card')).id;
  const c = await start(other, bC, 'full'); out.ids.C = c.data.payment.id;
  fake.captureMode = 'INSTRUMENT_DECLINED';
  const d = await start(other, bD, 'full'); out.ids.D = d.data.payment.id;
  approve(d.data.payment.gatewayOrderId, { paypal: {} });
  await act(other, out.ids.D, 'capture');
  fake.captureMode = 'COMPLETED';
  out.ids.E = (await pay(customer, bE, 'full')).id;
  out.ids.F = (await pay(other, bF, 'full')).id;
  const g = await start(customer, bG, 'full'); out.ids.G = g.data.payment.id;
  await act(customer, out.ids.G, 'cancel');

  out.refunds = {};
  let r = await adminRefund(out.ids.A, { amount: 50, reason: 'Late pickup, partial goodwill refund' });
  out.refunds.A = { status: r.status, body: r.body };
  r = await adminRefund(out.ids.E, { reason: 'Booking cancelled by the owner' });
  out.refunds.E = { status: r.status, body: r.body };
  fake.refundMode = 'PENDING';
  r = await adminRefund(out.ids.F, { amount: 30, reason: 'Wrong car delivered' });
  out.refunds.F = { status: r.status, body: r.body };
  fake.refundMode = 'COMPLETED';
  fs.writeFileSync('/tmp/e2e.json', JSON.stringify(out, null, 2));

  http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/fake/refund-mode') fake.refundMode = u.searchParams.get('mode');
    if (u.pathname === '/fake/approve') { approve(u.searchParams.get('order'), u.searchParams.get('source') === 'card' ? { card: {} } : { paypal: {} }); }
    if (u.pathname === '/fake/new-partner') {
      (async () => {
        const stamp = Date.now();
        const user = await makeUser(`np${stamp}`, 'partner');
        const np = (await query(`INSERT INTO partners (user_id, company_name, status) VALUES ($1, 'New Partner Co', 'active') RETURNING id`, [user.id])).rows[0];
        fake.seller = { ...fake.seller, merchant_id: 'SELLERNEW0001', tracking_id: `ccs-sandbox-partner-${np.id}` };
        res.end(String(np.id));
      })();
      return;
    }
    if (u.pathname === '/fake/booking') {
      booking(u.searchParams.get('owner') === 'other' ? other : customer, Number(u.searchParams.get('total') || 200)).then((id) => res.end(String(id)));
      return;
    }
    if (u.pathname === '/fake/complete-refunds') for (const rf of fake.refunds.values()) if (rf.status === 'PENDING') { rf.status = 'COMPLETED'; markRefunded(rf.order, rf); }
    res.end('ok');
  }).listen(5056, '127.0.0.1');
  console.log('E2E fixture ready');
}
serve().catch((e) => { console.error(e); process.exit(1); });
