import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SplitScreen } from "@/components/split-screen";
import { findBill, sampleBills } from "@/lib/bills";

export const dynamicParams = false;

export function generateStaticParams() {
  return sampleBills.map(({ id }) => ({ id }));
}

export async function generateMetadata({ params }: PageProps<"/bill/[id]">): Promise<Metadata> {
  const bill = findBill((await params).id);
  return { title: bill && `Split ${bill.restaurant}` };
}

export default async function BillPage({ params }: PageProps<"/bill/[id]">) {
  const bill = findBill((await params).id);
  if (!bill) notFound();
  return <SplitScreen bill={bill} />;
}
