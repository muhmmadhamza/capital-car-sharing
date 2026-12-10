// @vitest-environment jsdom
// The admin's PayPal seller connection card, rendered and driven against the REAL backend and PostgreSQL.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: any) => <a href={String(href)} {...rest}>{children}</a> }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), useRouter: () => ({ push() {}, replace() {} }), usePathname: () => "/" }));

const FIXTURE = "/tmp/e2e.json";
const run = existsSync(FIXTURE);
const d = run ? JSON.parse(readFileSync(FIXTURE, "utf8")) : null;
const sql = (q: string) => execSync(`su postgres -c "psql capital_car_sharing -At -c \\"${q}\\""`).toString().trim();
const control = async (path: string) => (await fetch(`http://127.0.0.1:5056${path}`)).text();

let Card: typeof import("@/components/admin/partners/PartnerPaypalCard").PartnerPaypalCard;
let Provider: typeof import("@/components/admin/ui").AdminToastProvider;
const show = (id: number) => render(<Provider><Card partnerId={id} /></Provider>);

describe.runIf(run)("PayPal seller connection card against the real backend", () => {
  beforeAll(async () => {
    process.env.NEXT_PUBLIC_API_URL = "http://127.0.0.1:5055/api";
    window.localStorage.setItem("ccs_token", d.tokens.admin);
    Card = (await import("@/components/admin/partners/PartnerPaypalCard")).PartnerPaypalCard;
    Provider = (await import("@/components/admin/ui")).AdminToastProvider;
  });
  afterEach(() => cleanup());

  it("shows a connected partner as the server recorded it", async () => {
    show(d.users.partner);
    await screen.findByText("Connected");
    expect(screen.getByText("SELLERTEST001")).toBeTruthy();
    expect(screen.getByText("Cards").nextElementSibling!.textContent).toBe("Enabled");
    expect(screen.getByText("Apple Pay").nextElementSibling!.textContent).toBe("Not enabled");
  });

  it("walks a new partner through connecting; only PayPal's answer (via the server) makes it connected", async () => {
    const user = userEvent.setup();
    const id = Number(await control("/fake/new-partner"));
    show(id);
    await screen.findByText("Not connected");

    await user.click(screen.getByRole("button", { name: "Create onboarding link" }));
    const link = await screen.findByRole("link", { name: /Open the PayPal onboarding page/ });
    expect(link.getAttribute("href")).toContain("paypal.com/onboard");
    expect(link.getAttribute("rel")).toContain("noopener");

    const posts = vi.spyOn(globalThis, "fetch");
    await user.type(screen.getByLabelText("PayPal merchant ID"), "bad id");
    await user.click(screen.getByRole("button", { name: "Confirm with PayPal" }));
    expect(screen.getByRole("alert").textContent).toMatch(/8 to 32 capital letters and digits/);
    expect(posts.mock.calls.filter(([, i]) => (i as RequestInit | undefined)?.method === "POST")).toHaveLength(0);
    posts.mockRestore();

    await user.clear(screen.getByLabelText("PayPal merchant ID"));
    await user.type(screen.getByLabelText("PayPal merchant ID"), "WRONGMERCH001");
    await user.click(screen.getByRole("button", { name: "Confirm with PayPal" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/not connected through this partner/));
    expect(screen.getByText("Not connected")).toBeTruthy();
    expect(sql(`select count(*) from partner_paypal_accounts where partner_id=${id}`)).toBe("0");

    await user.clear(screen.getByLabelText("PayPal merchant ID"));
    await user.type(screen.getByLabelText("PayPal merchant ID"), "sellernew0001");
    await user.click(screen.getByRole("button", { name: "Confirm with PayPal" }));
    await screen.findByText(/PayPal confirmed this account/);
    await screen.findByText("Connected");
    expect(sql(`select ready from partner_paypal_accounts where partner_id=${id}`)).toBe("t");
  });

  it("shows an error with a retry when the server cannot be reached", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));
    show(d.users.partner);
    await waitFor(() => expect(within(screen.getByRole("alert")).getByRole("button", { name: "Try again" })).toBeTruthy());
    vi.restoreAllMocks();
  });
});
