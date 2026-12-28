import type { Metadata } from "next";
import { PhotoBill } from "@/components/photo-bill";

export const metadata: Metadata = { title: "Split your bill" };

export default function PhotoBillPage() {
  return <PhotoBill screen="split" />;
}
