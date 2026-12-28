import type { Metadata } from "next";
import { PhotoBill } from "@/components/photo-bill";

export const metadata: Metadata = { title: "Check your bill" };

export default function PhotoCheckPage() {
  return <PhotoBill screen="check" />;
}
