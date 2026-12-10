// @vitest-environment jsdom
// Renders the REAL admin payment screens in jsdom and drives them like a person would, against the REAL backend and
// PostgreSQL (PayPal simulated by the backend's fixture server). Skipped when /tmp/e2e.json does not exist.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: any) => <a href={typeof href === "string" ? href : String(href)} {...rest}>{children}</a> }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {} }), usePathname: () => "/admin/payments" }));

const FIXTURE = "/tmp/e2e.json";
const run = existsSync(FIXTURE);
const d = run ? JSON.parse(readFileSync(FIXTURE, "utf8")) : null;
const sql = (q: string) => execSync(`su postgres -c "psql capital_car_sharing -At -c \\"${q}\\""`).toString().trim();
const ref = (id: number) => sql(`select reference from payments where id=${id}`);

let Dashboard: typeof import("@/components/admin/payments/PaymentsDashboard").PaymentsDashboard;
let Details: typeof import("@/components/admin/payments/PaymentDetailsView").PaymentDetailsView;
let Provider: typeof import("@/components/admin/ui").AdminToastProvider;

const dataRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const card = (label: string) => {
  const scope = ["Captured amount", "Refunded amount", "Platform commission", "Partner earnings"].includes(label) ? "Payment totals" : "Payment summary";
  return within(screen.getByRole("region", { name: scope })).getByText(label).closest("div")!;
};

describe.runIf(run)("admin payment screens against the real backend", () => {
  beforeAll(async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:5055/api";
    window.localStorage.setItem("ccs_token", d.tokens.admin);
    Dashboard = (await import("@/components/admin/payments/PaymentsDashboard")).PaymentsDashboard;
    Details = (await import("@/components/admin/payments/PaymentDetailsView")).PaymentDetailsView;
    Provider = (await import("@/components/admin/ui")).AdminToastProvider;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });
  const dashboard = () => render(<Provider><Dashboard /></Provider>);
  const details = (id: number | string) => render(<Provider><Details id={String(id)} /></Provider>);

  it("shows a loading state first, then the summary from the server", async () => {
    dashboard();
    expect(screen.getAllByRole("status").length).toBeGreaterThan(0);
    await waitFor(() => expect(card("Total payments").textContent).toContain("7"));
    expect(card("Successful").textContent).toContain("4");
    expect(card("Successful").textContent).toContain("2 of them refunded");
    expect(card("Pending").textContent).toContain("1");
    expect(card("Failed").textContent).toContain("1");
    expect(card("Refunded").textContent).toContain("1 partially refunded");
    expect(card("Captured amount").textContent).toContain("$470.00");
    expect(card("Refunded amount").textContent).toContain("$150.00");
    expect(card("Platform commission").textContent).toMatch(/\$\d/);
    expect(card("Partner earnings").textContent).toMatch(/\$\d/);
  });

  it("lists every payment with customer, booking, method, amount and status", async () => {
    dashboard();
    await waitFor(() => expect(dataRows()).toHaveLength(7));
    const rowA = dataRows().find((r) => r.textContent!.includes(ref(d.ids.A)))!;
    expect(rowA.textContent).toContain("Ayesha Khan");
    expect(rowA.textContent).toContain("Lahore Rentals");
    expect(rowA.textContent).toContain("$200.00");
    expect(rowA.textContent).toContain("$50.00 refunded");
    expect(rowA.textContent).toContain("Partially refunded");
    expect(dataRows().find((r) => r.textContent!.includes(ref(d.ids.E)))!.textContent).toContain("Refunded");
    expect(dataRows().find((r) => r.textContent!.includes(ref(d.ids.D)))!.textContent).toContain("Failed");
    expect(dataRows().find((r) => r.textContent!.includes(ref(d.ids.C)))!.textContent).toContain("Pending");
    expect(dataRows().find((r) => r.textContent!.includes(ref(d.ids.G)))!.textContent).toContain("Cancelled");
    expect(dataRows().find((r) => r.textContent!.includes(ref(d.ids.B)))!.textContent).toContain("Debit or credit card");
  });

  it("filters by status and method on the server", async () => {
    const user = userEvent.setup();
    dashboard();
    await waitFor(() => expect(dataRows()).toHaveLength(7));
    await user.selectOptions(screen.getByLabelText("Status"), "failed");
    await waitFor(() => expect(dataRows()).toHaveLength(1));
    expect(dataRows()[0].textContent).toContain(ref(d.ids.D));
    await user.selectOptions(screen.getByLabelText("Status"), "all");
    await user.selectOptions(screen.getByLabelText("Method"), "card");
    await waitFor(() => expect(dataRows()).toHaveLength(1));
    expect(dataRows()[0].textContent).toContain(ref(d.ids.B));
  });

  it("searches by customer name, email, booking and reference; shows the empty state; clears", async () => {
    const user = userEvent.setup();
    dashboard();
    await waitFor(() => expect(dataRows()).toHaveLength(7));
    const box = screen.getByRole("searchbox");
    await user.type(box, "bilal");
    await waitFor(() => expect(dataRows()).toHaveLength(3));
    await user.clear(box);
    await user.type(box, "pay-test-ayesha@example");
    await waitFor(() => expect(dataRows()).toHaveLength(4));
    await user.clear(box);
    await user.type(box, ref(d.ids.D).toLowerCase());
    await waitFor(() => expect(dataRows()).toHaveLength(1));
    await user.clear(box);
    await user.type(box, "zzzz-no-such");
    await waitFor(() => expect(screen.getByText("No payments match your filters")).toBeTruthy());
    await user.click(screen.getAllByRole("button", { name: /clear/i })[0]);
    await waitFor(() => expect(dataRows()).toHaveLength(7));
  });

  it("filters by date range", async () => {
    dashboard();
    await waitFor(() => expect(dataRows()).toHaveLength(7));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2099-01-01" } });
    await waitFor(() => expect(screen.getByText("No payments match your filters")).toBeTruthy());
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2000-01-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2099-01-01" } });
    await waitFor(() => expect(dataRows()).toHaveLength(7));
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2000-06-01" } });
    await waitFor(() => expect(screen.getByText("No payments match your filters")).toBeTruthy());
  });

  it("shows refund history with a Check with PayPal button only on the pending one", async () => {
    dashboard();
    const panel = await screen.findByRole("region", { name: "Refund history" });
    await within(panel).findByText("Wrong car delivered");
    expect(within(panel).getByText("Late pickup, partial goodwill refund")).toBeTruthy();
    expect(within(panel).getByText("Booking cancelled by the owner")).toBeTruthy();
    expect(within(panel).getAllByRole("button", { name: "Check with PayPal" })).toHaveLength(1);
  });

  it("shows an error with a retry when the server cannot be reached", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    dashboard();
    await waitFor(() => expect(screen.getAllByRole("alert").length).toBeGreaterThan(0));
    expect(screen.getAllByRole("button", { name: "Try again" }).length).toBeGreaterThan(0);
  });

  it("payment page: customer, booking totals, refund history and the earnings ledger", async () => {
    details(d.ids.A);
    await screen.findByText(`Payment ${ref(d.ids.A)}`);
    expect(screen.getAllByText("Ayesha Khan").length).toBeGreaterThan(0);
    expect(screen.getByText("Late pickup, partial goodwill refund")).toBeTruthy();
    expect(screen.getByText("Still refundable").parentElement!.textContent).toContain("$150.00");
    expect(screen.getByRole("button", { name: "Refund payment" })).toBeTruthy();
    expect(screen.getByRole("table", { name: "Earnings ledger entries" })).toBeTruthy();
  });

  it("refund dialog: reason required, amount never above what is refundable; nothing is sent when invalid", async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(globalThis, "fetch");
    details(d.ids.A);
    await user.click(await screen.findByRole("button", { name: "Refund payment" }));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByRole("button", { name: "Refund in full" }));
    expect(within(dlg).getByText(/at least 3 characters/)).toBeTruthy();
    await user.click(within(dlg).getByLabelText(/Part of it/));
    await user.type(within(dlg).getByLabelText(/Amount/), "150.01");
    expect(within(dlg).getByText(/most that can be refunded is 150\.00/)).toBeTruthy();
    await user.clear(within(dlg).getByLabelText(/Amount/));
    await user.type(within(dlg).getByLabelText(/Amount/), "0");
    expect(within(dlg).getByText(/above zero/)).toBeTruthy();
    expect(spy.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST")).toHaveLength(0);
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.A}`))).toBe(50);
  });

  it("a valid partial refund goes through the server and the page then shows the server's numbers", async () => {
    const user = userEvent.setup();
    details(d.ids.A);
    await user.click(await screen.findByRole("button", { name: "Refund payment" }));
    const dlg = await screen.findByRole("dialog");
    await user.click(within(dlg).getByLabelText(/Part of it/));
    await user.type(within(dlg).getByLabelText(/Amount/), "25");
    await user.type(within(dlg).getByLabelText("Reason"), "Scratch found on return");
    await user.click(within(dlg).getByRole("button", { name: "Refund this amount" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await screen.findByText(/Refund completed/);
    await waitFor(() => expect(screen.getByText("Scratch found on return")).toBeTruthy());
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.A}`))).toBe(75);
    expect(screen.getByText("Still refundable").parentElement!.textContent).toContain("$125.00");
  });

  it("a server rejection is shown in the dialog and nothing changes", async () => {
    const user = userEvent.setup();
    await fetch("http://127.0.0.1:5056/fake/refund-mode?mode=reject");
    details(d.ids.B);
    await user.click(await screen.findByRole("button", { name: "Refund payment" }));
    const dlg = await screen.findByRole("dialog");
    await user.type(within(dlg).getByLabelText("Reason"), "Customer changed plans");
    await user.click(within(dlg).getByRole("button", { name: "Refund in full" }));
    await waitFor(() => expect(within(dlg).getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("dialog")).toBeTruthy();
    await fetch("http://127.0.0.1:5056/fake/refund-mode?mode=COMPLETED");
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.B}`))).toBe(0);
  });

  it("a payment that cannot be refunded has no Refund button and says why", async () => {
    details(d.ids.C);
    await screen.findByText(`Payment ${ref(d.ids.C)}`);
    expect(screen.queryByRole("button", { name: "Refund payment" })).toBeNull();
    expect(screen.getByText("Only a successful payment can be refunded.")).toBeTruthy();
    cleanup();
    details(d.ids.E);
    await screen.findByText(`Payment ${ref(d.ids.E)}`);
    expect(screen.queryByRole("button", { name: "Refund payment" })).toBeNull();
    expect(screen.getByText("This payment has already been refunded in full.")).toBeTruthy();
  });

  it("a payment with a refund in progress blocks a second one; Check with PayPal asks PayPal, not the browser", async () => {
    const user = userEvent.setup();
    details(d.ids.F);
    await screen.findByText(`Payment ${ref(d.ids.F)}`);
    expect(screen.queryByRole("button", { name: "Refund payment" })).toBeNull();
    expect(screen.getByText(/refund is already in progress/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Check with PayPal" }));
    await screen.findByText(/PayPal has not finished this refund yet/);
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.F}`))).toBe(0);
    await fetch("http://127.0.0.1:5056/fake/complete-refunds");
    await user.click(screen.getByRole("button", { name: "Check with PayPal" }));
    await screen.findByText(/PayPal confirmed the refund/);
    await waitFor(() => expect(screen.queryByRole("button", { name: "Check with PayPal" })).toBeNull());
    expect(Number(sql(`select refunded_amount from payments where id=${d.ids.F}`))).toBe(30);
  });

  it("an unknown or malformed payment id shows a not-found page", async () => {
    details(999999);
    await screen.findByText("Payment not found");
    cleanup();
    details("abc");
    await screen.findByText("Payment not found");
  });
});
