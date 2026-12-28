import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CollectScreen } from "@/components/collect-screen";
import { findBill, sampleBills } from "@/lib/bills";

export const dynamicParams = false;

export function generateStaticParams() {
  return sampleBills.map(({ id }) => ({ id }));
}

export async function generateMetadata({
  params,
}: PageProps<"/bill/[id]/collect">): Promise<Metadata> {
  const bill = findBill((await params).id);
  return { title: bill && `Collect for ${bill.restaurant}` };
}

export default async function CollectPage({ params }: PageProps<"/bill/[id]/collect">) {
  const bill = findBill((await params).id);
  if (!bill) notFound();
  return <CollectScreen bill={bill} />;
}
