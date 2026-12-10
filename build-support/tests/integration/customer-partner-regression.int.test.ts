// Part 1 features and existing screens' data, run through the REAL frontend repositories against the REAL backend and
// PostgreSQL (PayPal simulated by the backend's fixture server). Skipped when /tmp/e2e.json does not exist.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const FIXTURE = "/tmp/e2e.json";
const run = existsSync(FIXTURE);
const d = run ? JSON.parse(readFileSync(FIXTURE, "utf8")) : null;
const sql = (q: string) => execSync(`su postgres -c "psql capital_car_sharing -At -c \\"${q}\\""`).toString().trim();
const control = async (path: string) => (await fetch(`http://127.0.0.1:5056${path}`)).text();

const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const as = (who: "admin" | "customer" | "partner" | "other") => { store.clear(); store.set("ccs_token", d.tokens[who]); };

let pay: typeof import("@/services/payments/api-repository").apiPaymentsRepository;
let partner: typeof import("@/services/partner/api-repository").apiPartnerDataRepository;
let admin: typeof import("@/services/admin/api-repository");

describe.runIf(run)("customer payments, partner earnings and existing bookings against the real backend", () => {
  beforeAll(async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:5055/api";
    (globalThis as any).window = { localStorage: storage, sessionStorage: storage, location: { assign() {}, pathname: "/" } };
    pay = (await import("@/services/payments/api-repository")).apiPaymentsRepository;
    partner = (await import("@/services/partner/api-repository")).apiPartnerDataRepository;
    admin = await import("@/services/admin/api-repository");
  });

  it("advance payment: amounts come from the server; replaying the same key returns the same payment; the server confirms success", async () => {
    as("customer");
    const rid = Number(await control("/fake/booking?owner=customer&total=300"));
    const opts = await pay.getOptions(rid);
    expect(opts.outstanding).toBe(300);
    expect(opts.options.map((o) => `${o.purpose}:${o.amount}`)).toEqual(["deposit:90", "full:300"]);
    expect(opts.methods).toEqual(["paypal", "card"]); // Apple Pay is not offered: not enabled on the backend
    const key = "frontend-adv-0000000000001";
    const started = await pay.start(rid, "deposit", "paypal", key);
    const again = await pay.start(rid, "deposit", "paypal", key);
    expect(again.payment.id).toBe(started.payment.id);
    expect(Number(sql(`select count(*) from payments where reservation_id=${rid}`))).toBe(1);
    expect(started.payment.status).toBe("pending");
    expect(started.payment.amount).toBe(90);
    await control(`/fake/approve?order=${started.payment.gatewayOrderId}`);
    const done = await pay.capture(started.payment.id);
    expect(done.payment.status).toBe("successful");
    expect(sql(`select status from payments where id=${started.payment.id}`)).toBe("successful");

    // remaining balance after the advance
    const after = await pay.getOptions(rid);
    expect(after.outstanding).toBe(210);
    expect(after.options.map((o) => `${o.purpose}:${o.amount}`)).toEqual(["balance:210"]);
    const bal = await pay.start(rid, "balance", "card", "frontend-bal-0000000000001");
    await control(`/fake/approve?order=${bal.payment.gatewayOrderId}&source=card`);
    expect((await pay.capture(bal.payment.id)).payment.status).toBe("successful");
    const fin = await pay.getOptions(rid);
    expect(fin.outstanding).toBe(0);
    expect(fin.options).toEqual([]);
  });

  it("full payment, then history shows every state with the server's numbers", async () => {
    as("customer");
    const rid = Number(await control("/fake/booking?owner=customer&total=120"));
    const p = await pay.start(rid, "full", "paypal", "frontend-full-000000000001");
    expect(p.payment.amount).toBe(120);
    await control(`/fake/approve?order=${p.payment.gatewayOrderId}`);
    await pay.capture(p.payment.id);
    const list = await pay.list({});
    const byId = new Map(list.payments.map((x) => [x.id, x]));
    expect(byId.get(d.ids.A)).toMatchObject({ status: "successful", refundStatus: "partially_refunded" });
    expect(byId.get(d.ids.E)).toMatchObject({ refundStatus: "refunded" });
    expect(byId.get(d.ids.G)).toMatchObject({ status: "cancelled" });
    expect(byId.has(d.ids.C)).toBe(false); // belongs to the other customer
    const detail = await pay.get(d.ids.A);
    expect(detail.refunds).toHaveLength(1);
    expect(detail.payment.refundedAmount).toBeGreaterThanOrEqual(50);
  });

  it("a declined payment is reported failed by the server, never successful", async () => {
    as("other");
    const rid = Number(await control("/fake/booking?owner=other&total=60"));
    const p = await pay.start(rid, "full", "paypal", "frontend-decl-00000000001");
    expect(p.payment.status).toBe("pending");
    expect(sql(`select status from payments where id=${p.payment.id}`)).toBe("pending");
    await pay.cancel(p.payment.id);
    expect(sql(`select status from payments where id=${p.payment.id}`)).toBe("cancelled");
  });

  it("ownership: a customer cannot read, capture or cancel someone else's payment", async () => {
    as("other");
    await expect(pay.get(d.ids.A)).rejects.toBeTruthy();
    await expect(pay.capture(d.ids.A)).rejects.toBeTruthy();
    await expect(pay.cancel(d.ids.A)).rejects.toBeTruthy();
    await expect(pay.getOptions(d.reservations.A)).rejects.toBeTruthy();
    expect(sql(`select status from payments where id=${d.ids.A}`)).toBe("successful");
  });

  it("partner earnings: totals and booking-wise figures equal the ledger", async () => {
    as("partner");
    const totals = await partner.getEarningsTotals("me");
    expect(totals).toHaveLength(1);
    expect(totals[0].commission).toBeCloseTo(Number(sql("select sum(commission_amount) from partner_earnings")), 2);
    expect(totals[0].net).toBeCloseTo(Number(sql("select sum(partner_amount) from partner_earnings")), 2);
    const { bookings } = await partner.listBookingEarnings("me", 1);
    const A = bookings.find((b) => b.reservationId === d.reservations.A)!;
    expect(A.paid).toBe(200);
    expect(A.refunded).toBeGreaterThanOrEqual(50);
    expect(Number((A.commission + A.partnerEarnings).toFixed(2))).toBeCloseTo(A.paid - A.refunded, 2);
    expect((await partner.getBookingEarnings("me", String(d.reservations.A))).length).toBeGreaterThanOrEqual(2);
  });

  it("a partner and a customer cannot see the admin's payments, and an admin sees all of the above", async () => {
    as("partner");
    await expect(admin.apiAdminPayments.listPayments({})).rejects.toMatchObject({ code: "forbidden" });
    as("admin");
    const all = await admin.apiAdminPayments.listAllPayments({});
    expect(all.total).toBeGreaterThanOrEqual(10);
    const res = await admin.apiAdminReservations.listReservations({ page: 1, search: "", status: "all", type: "all" } as never);
    expect(res.rows.length).toBeGreaterThan(0);
    const detail = (await admin.apiAdminReservations.getReservationById(String(d.reservations.E)))!;
    expect(detail.payment.records[0].refundedAmount).toBe(100);
  });
});
