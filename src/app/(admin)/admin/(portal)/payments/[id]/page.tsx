import type { Metadata } from "next";
import { PaymentDetailsView } from "@/components/admin/payments/PaymentDetailsView";

export const metadata: Metadata = { title: "Payment details" };

export default async function AdminPaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <PaymentDetailsView id={id} />;
}
