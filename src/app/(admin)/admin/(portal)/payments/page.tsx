import type { Metadata } from "next";
import { Suspense } from "react";
import { PaymentsDashboard } from "@/components/admin/payments/PaymentsDashboard";

export const metadata: Metadata = { title: "Payments" };

export default function AdminPaymentsPage() {
  return (
    <Suspense>
      <PaymentsDashboard />
    </Suspense>
  );
}
