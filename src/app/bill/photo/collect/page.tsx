import type { Metadata } from "next";
import { PhotoBill } from "@/components/photo-bill";

export const metadata: Metadata = { title: "Collect for your bill" };

export default function PhotoCollectPage() {
  return <PhotoBill screen="collect" />;
}
