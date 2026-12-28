"use client";

import Link from "next/link";
import { useChecking, usePhotoBill, useReady } from "@/lib/store";
import { CheckScreen } from "./check-screen";
import { CollectScreen } from "./collect-screen";
import { SplitScreen } from "./split-screen";

/** Opens the bill read from the payer's photo. It exists only on their device, so it may be gone. */
export function PhotoBill({ screen }: { screen: "check" | "split" | "collect" }) {
  const ready = useReady();
  const checking = useChecking();
  const bill = usePhotoBill();

  if (!ready) return <main className="min-h-dvh" aria-busy="true" />;
  if (screen === "check" && checking) return <CheckScreen key={checking.scanId} saved={checking} />;
  if (screen === "split" && bill) return <SplitScreen bill={bill} />;
  if (screen === "collect" && bill) return <CollectScreen bill={bill} />;

  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-5 py-10">
      <section className="slip px-6 pt-8">
        <h1 className="text-2xl leading-tight font-bold">
          {checking ? "Finish checking your bill first" : "No bill has been read on this device"}
        </h1>
        <p className="mt-2 text-lg leading-snug text-ink-soft">
          {checking
            ? "It can be split once the lines add up to the total."
            : "Bills from a photo stay on the phone that read them."}
        </p>
        <Link
          href={checking ? "/bill/photo/check" : "/scan"}
          className="mt-6 grid min-h-12 place-items-center rounded-md bg-folder px-4 font-semibold text-white"
        >
          {checking ? "Check the bill" : "Read my bill"}
        </Link>
        <Link href="/" className="mt-2 grid min-h-11 place-items-center underline underline-offset-4">
          See all bills
        </Link>
      </section>
    </main>
  );
}
