import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentReturn } from "@/components/payments/PaymentReturn";

export const metadata: Metadata = { title: "Payment cancelled" };

export default function PaymentCancelledPage() {
  return (
    <Suspense>
      <PaymentReturn action="cancel" />
    </Suspense>
  );
}
