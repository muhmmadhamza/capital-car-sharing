import type { Metadata } from "next";
import { Button } from "@/components/ui/Button";

export const metadata: Metadata = { title: "PayPal connection received" };

/** Where PayPal sends a partner after onboarding. The connection only counts once an admin has confirmed it with PayPal. */
export default function PartnerPaypalReturnPage() {
  return (
    <section className="mx-auto max-w-xl px-4 py-16 text-center sm:py-24">
      <span aria-hidden="true" className="mx-auto mb-5 block h-1 w-12 rounded-full bg-gold-500" />
      <h1 className="font-display text-3xl font-semibold text-navy-900">Thank you, PayPal sent you back</h1>
      <p className="mt-4 text-muted">
        Your PayPal details were received. Online payments are switched on for your cars once Capital Car Sharing has confirmed your PayPal account. You do not need to do anything else.
      </p>
      <div className="mt-8">
        <Button href="/partner/dashboard" variant="navy">Go to my dashboard</Button>
      </div>
    </section>
  );
}
