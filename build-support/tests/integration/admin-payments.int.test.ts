// Runs the REAL admin repository code over HTTP against the REAL backend and PostgreSQL (PayPal simulated by the backend's
// fixture server, scripts/e2e-server.js). Skipped when /tmp/e2e.json does not exist.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

const FIXTURE = "/tmp/e2e.json";
const run = existsSync(FIXTURE);
const d = run ? JSON.parse(readFileSync(FIXTURE, "utf8")) : null;
const BASE = "http://127.0.0.1:5055/api";
const sql = (q: string) => execSync(`su postgres -c "psql capital_car_sharing -At -c \\"${q}\\""`).toString().trim();
const control = (path: string) => fetch(`http://127.0.0.1:5056${path}`);

const store = new Map<string, string>();
const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
const as = async (who: "admin" | "customer" | "partner" | "other" | null) => {
  store.clear();
  if (who) store.set("ccs_token", d.tokens[who]);
};

let repo: typeof import("@/services/admin/payment.service");
let reservations: typeof import("@/services/admin/api-repository");

describe.runIf(run)("admin payments against the real backend", () => {
  beforeAll(async () => {
    process.env.NEXT_PUBLIC_API_URL = BASE;
    (globalThis as any).window = { localStorage: storage, sessionStorage: storage, location: { assign() {}, pathname: "/admin/payments" } };
    repo = await import("@/services/admin/payment.service");
    reservations = await import("@/services/admin/api-repository");
    await as("admin");
  });

  it("summary counts equal what is in the database", async () => {
    const s = await repo.getPaymentStats();
    const n = (where: string) => Number(sql(`select count(*) from payments p where ${where}`));
    expect(s.counts.total).toBe(n("true"));
    expect(s.counts.successful).toBe(n("p.status='successful'"));
    expect(s.counts.pending).toBe(n("p.status='pending'"));
    expect(s.counts.failed).toBe(n("p.status='failed'"));
    expect(s.counts.cancelled).toBe(n("p.status='cancelled'"));
    expect(s.counts.refunded).toBe(n("p.status='successful' and p.refunded_amount>=p.amount"));
    expect(s.counts.partiallyRefunded).toBe(n("p.status='successful' and p.refunded_amount>0 and p.refunded_amount<p.amount"));
    expect([s.counts.total, s.counts.successful, s.counts.pending, s.counts.failed, s.counts.cancelled, s.counts.refunded, s.counts.partiallyRefunded]).toEqual([7, 4, 1, 1, 1, 1, 1]);
  });

  it("captured, refunded, commission and partner earnings equal the database", async () => {
    const s = await repo.getPaymentStats();
    expect(s.moneyIncomplete).toBe(false);
    expect(s.money).toHaveLength(1);
    const m = s.money[0];
    expect(m.captured).toBe(Number(sql("select coalesce(sum(amount),0) from payments where status='successful'")));
    expect(m.refunded).toBe(Number(sql("select coalesce(sum(refunded_amount),0) from payments where status='successful'")));
    expect(m.commission).toBeCloseTo(Number(sql("select coalesce(sum(commission_amount),0) from partner_earnings")), 2);
    expect(m.partnerEarnings).toBeCloseTo(Number(sql("select coalesce(sum(partner_amount),0) from partner_earnings")), 2);
    expect(m.captured).toBe(470);
    expect(m.refunded).toBe(150);
  });

  it("server filters: status and method; paging", async () => {
    expect((await repo.listPayments({ status: "failed" })).payments.map((p) => p.id)).toEqual([d.ids.D]);
    expect((await repo.listPayments({ method: "card" })).payments.map((p) => p.id)).toEqual([d.ids.B]);
    expect((await repo.listPayments({ status: "refunded" })).payments.map((p) => p.id)).toEqual([d.ids.E]);
    expect((await repo.listPayments({ status: "partially_refunded" })).payments.map((p) => p.id)).toEqual([d.ids.A]);
    const page = await repo.listPayments({ page: 2, limit: 3 });
    expect(page.payments).toHaveLength(3);
    expect(page.total).toBe(7);
    expect(page.totalPages).toBe(3);
    const all = await repo.listAllPayments({});
    expect(all.payments).toHaveLength(7);
    expect(all.truncated).toBe(false);
  });

  it("each row carries customer, partner and booking details", async () => {
    const p = (await repo.listAllPayments({})).payments.find((x) => x.id === d.ids.A)!;
    expect(p.customerName).toBe("Ayesha Khan");
    expect(p.customerEmail).toBe("pay-test-ayesha@example.test");
    expect(p.partnerCompanyName).toBe("Lahore Rentals");
    expect(p.bookingReference).toBeTruthy();
    expect(p.refundedAmount).toBe(50);
  });

  it("payment details: booking totals, refund history, ledger entries", async () => {
    const x = (await repo.getPayment(d.ids.A))!;
    expect(x.booking).toMatchObject({ total: 200, paid: 200, refunded: 50, netPaid: 150, outstanding: 0 });
    expect(x.refunds).toHaveLength(1);
    expect(x.refunds[0]).toMatchObject({ amount: 50, status: "successful", source: "admin", reason: "Late pickup, partial goodwill refund" });
    expect(x.refunds[0].requestedBy?.id).toBe(d.users.admin);
    expect(x.earnings.map((e) => e.entryType).sort()).toEqual(["payment", "refund"]);
    expect(await repo.getPayment(9999999)).toBeNull();
  });

  it("the admin booking screen's payment block lists the real records", async () => {
    const r = (await reservations.apiAdminReservations.getReservationById(String(d.reservations.A)))!;
    expect(r.payment.records.map((x) => x.id)).toEqual([d.ids.A]);
    expect(r.payment.records[0].amount).toBe(200);
  });

  it("refund history lists every refund and filters by status", async () => {
    const all = await repo.listRefunds({});
    expect(all.total).toBe(3);
    const pending = await repo.listRefunds({ status: "pending" });
    expect(pending.refunds.map((r) => r.paymentId)).toEqual([d.ids.F]);
    expect(pending.refunds[0].paymentReference).toBeTruthy();
  });

  it("authorization: only an admin can use these endpoints; ownership of customer payments is enforced", async () => {
    for (const who of ["customer", "partner", null] as const) {
      await as(who);
      await expect(repo.listPayments({})).rejects.toMatchObject({ code: who ? "forbidden" : "unauthenticated" });
      await expect(repo.getPayment(d.ids.A)).rejects.toBeTruthy();
      await expect(repo.refundPayment(d.ids.B, { reason: "attempt" }, "auth-test-key-000000001")).rejects.toBeTruthy();
    }
    // the other customer cannot read someone else's payment through the customer API
    const res = await fetch(`${BASE}/customers/me/payments/${d.ids.A}`, { headers: { Authorization: `Bearer ${d.tokens.other}` } });
    expect(res.status).toBe(404);
    await as("admin");
  });

  it("refund rules: reason required, never above the captured amount, only successful payments", async () => {
    await expect(repo.refundPayment(d.ids.B, { amount: 90.01, reason: "too much" }, "k-over-000000000000001")).rejects.toMatchObject({ code: expect.stringMatching(/invalid_input|conflict/) });
    await expect(repo.refundPayment(d.ids.B, { amount: 10, reason: "" }, "k-noreason-00000000001")).rejects.toMatchObject({ code: "invalid_input" });
    await expect(repo.refundPayment(d.ids.A, { amount: 150.01, reason: "more than is left" }, "k-over2-0000000000001")).rejects.toBeTruthy();
    await expect(repo.refundPayment(d.ids.C, { reason: "pending payment" }, "k-pending-000000000001")).rejects.toBeTruthy();
    await expect(repo.refundPayment(d.ids.D, { reason: "failed payment" }, "k-failed-0000000000001")).rejects.toBeTruthy();
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.B}`))).toBe(0);
  });

  it("a partial refund is recorded by the server and a replay with the same key does not refund twice", async () => {
    const first = await repo.refundPayment(d.ids.B, { amount: 10, reason: "Goodwill" }, "k-partial-00000000001");
    expect(first.refund).toMatchObject({ amount: 10, status: "successful" });
    const replay = await repo.refundPayment(d.ids.B, { amount: 10, reason: "Goodwill" }, "k-partial-00000000001");
    expect(replay.replayed).toBe(true);
    expect(replay.refund.id).toBe(first.refund.id);
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.B}`))).toBe(10);
    expect(Number(sql(`select count(*) from refunds where payment_id=${d.ids.B}`))).toBe(1);
    expect((await repo.getPayment(d.ids.B))!.booking.refunded).toBe(10);
  });

  it("a full refund (no amount) returns exactly what is left, then nothing more can be refunded", async () => {
    const full = await repo.refundPayment(d.ids.B, { reason: "Owner cancelled" }, "k-full-0000000000000001");
    expect(full.refund.amount).toBe(80);
    const x = (await repo.getPayment(d.ids.B))!;
    expect(x.payment.refundedAmount).toBe(90);
    await expect(repo.refundPayment(d.ids.B, { amount: 0.01, reason: "again" }, "k-after-0000000000000001")).rejects.toBeTruthy();
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.B}`))).toBe(90);
  });

  it("a refund PayPal has not finished stays pending until PayPal confirms; a second one is refused meanwhile", async () => {
    await expect(repo.refundPayment(d.ids.F, { amount: 5, reason: "second while pending" }, "k-second-000000000001")).rejects.toMatchObject({ code: "conflict" });
    const pending = (await repo.listRefunds({ status: "pending" })).refunds[0];
    const still = await repo.verifyRefund(pending.id);
    expect(still.status).toBe("pending");
    expect((await repo.getPayment(d.ids.F))!.payment.refundedAmount).toBe(0);
    await control("/fake/complete-refunds");
    const done = await repo.verifyRefund(pending.id);
    expect(done.status).toBe("successful");
    expect((await repo.getPayment(d.ids.F))!.payment.refundedAmount).toBe(30);
  });

  it("when PayPal rejects a refund, nothing is recorded as refunded", async () => {
    await control("/fake/refund-mode?mode=reject");
    await expect(repo.refundPayment(d.ids.F, { amount: 10, reason: "PayPal will refuse" }, "k-reject-00000000001")).rejects.toBeTruthy();
    await control("/fake/refund-mode?mode=COMPLETED");
    expect((await repo.getPayment(d.ids.F))!.payment.refundedAmount).toBe(30);
    expect(Number(sql(`select coalesce(sum(refunded_amount),0) from payments where id=${d.ids.F}`))).toBe(30);
  });

  it("dashboard numbers move with the refunds that were made", async () => {
    const s = await repo.getPaymentStats();
    expect(s.counts.refunded).toBe(2); // E and B
    expect(s.counts.partiallyRefunded).toBe(2); // A and F
    expect(s.money[0].refunded).toBe(Number(sql("select sum(refunded_amount) from payments where status='successful'")));
    expect(s.money[0].partnerEarnings).toBeCloseTo(Number(sql("select sum(partner_amount) from partner_earnings")), 2);
  });
});
