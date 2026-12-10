import type { Metadata } from "next";
import { EarningsView } from "@/components/partner/EarningsView";

export const metadata: Metadata = { title: "Earnings" };

export default function PartnerEarningsPage() {
  return <EarningsView />;
}
