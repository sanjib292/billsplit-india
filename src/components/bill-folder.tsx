"use client";

import Link from "next/link";
import { sampleBills, type Bill } from "@/lib/bills";
import { formatPaise } from "@/lib/money";
import { isSettled } from "@/lib/session";
import { splitBill } from "@/lib/split";
import { usePhotoBill, useSession } from "@/lib/store";

const tilt = ["-rotate-[1.6deg]", "rotate-[1.1deg]", "-rotate-[0.6deg]"];

export function useProgress(bill: Bill): string {
  const [session] = useSession(bill);
  if (Object.values(session.assignments).every((ids) => ids.length === 0)) return "Not split yet";
  const ids = session.people.map((person) => person.id);
  const { shares, unclaimed } = splitBill(bill, ids, session.assignments, session.tipPaise);
  const left = unclaimed.itemIds.length;
  if (left > 0) return left === 1 ? "1 item left to split" : `${left} items left to split`;
  const owed = shares
    .slice(1)
    .filter((share) => !isSettled(session, share.personId, share.totalPaise))
    .reduce((total, share) => total + share.totalPaise, 0);
  return owed > 0 ? `${formatPaise(owed)} to collect` : "All settled";
}

function TuckedBill({ bill, index }: { bill: Bill; index: number }) {
  const progress = useProgress(bill);
  return (
    <li className={index > 0 ? "-mt-7" : undefined}>
      <Link
        href={`/bill/${bill.id}`}
        className={`block bg-slip px-5 pt-4 pb-11 shadow-[0_-1px_8px_#2a041073] transition-transform duration-200 hover:-translate-y-2 outline-white focus-visible:-translate-y-2 ${tilt[index % tilt.length]}`}
      >
        <span className="block text-xl leading-tight font-semibold">{bill.restaurant}</span>
        <span className="mt-1 flex items-end justify-between gap-3">
          <span className="text-ink-soft">
            {bill.occasion}
            <br />
            {progress}
          </span>
          <span className="double-width text-2xl leading-tight">
            {formatPaise(bill.totalPaise)}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** The payer's own bill if there is one, then the samples, tucked into the folder they came in. */
export function BillFolder() {
  const photoBill = usePhotoBill();
  const bills = photoBill ? [photoBill, ...sampleBills] : sampleBills;
  return (
    <div className="px-1">
      <ul>
        {bills.map((bill, index) => (
          <TuckedBill key={bill.id} bill={bill} index={index} />
        ))}
      </ul>
      <div className="relative -mx-1 -mt-6 bg-folder-deep p-2 text-folder-soft shadow-[0_-4px_14px_#2a041080]">
        <p className="stitched px-4 py-4 leading-snug">
          {photoBill ? "Your bill, then three samples" : "Three sample bills"} from made-up
          restaurants, with real tax maths.
        </p>
      </div>
    </div>
  );
}
