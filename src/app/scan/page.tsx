import type { Metadata } from "next";
import { ScanScreen } from "@/components/scan-screen";

export const metadata: Metadata = { title: "Read my bill" };

export default function ScanPage() {
  return <ScanScreen />;
}
