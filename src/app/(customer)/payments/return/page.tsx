import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentReturn } from "@/components/payments/PaymentReturn";

export const metadata: Metadata = { title: "Payment result" };

export default function PaymentReturnPage() {
  return (
    <Suspense>
      <PaymentReturn action="capture" />
    </Suspense>
  );
}
