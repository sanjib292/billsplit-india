"use client";

import { useEffect, useRef, useState } from "react";
import type { LiveProblem } from "@/lib/live/api";
import type { Payee } from "@/lib/live/table";
import type { Live } from "@/lib/live/use-host";
import { qrShape } from "@/lib/qr";
import { PAYER_ID, type Person } from "@/lib/session";
import { PayeeFields } from "./payee-fields";
import { Saunf } from "./saunf";

const PROBLEMS: Partial<Record<LiveProblem, string>> = {
  closed: "The table closed. Open it again for a new code.",
  busy: "Too many tables are opening right now. Try again in a minute.",
  offline: "No answer from the table. Check your signal and try again.",
  full: "One bill can take 10 people.",
};

const button = "min-h-12 rounded-md px-4 text-lg font-semibold";

function Invite({ link }: { link: string }) {
  const [status, setStatus] = useState<string | null>(null);
  const qr = qrShape(link);

  async function send() {
    try {
      if (navigator.share) return await navigator.share({ url: link, text: "Tap what you had:" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(link);
      setStatus("Link copied.");
    } catch {
      setStatus("This browser blocked copying. Let friends scan the code.");
    }
  }

  return (
    <>
      <svg
        viewBox={`0 0 ${qr.size} ${qr.size}`}
        shapeRendering="crispEdges"
        role="img"
        aria-label="QR code that opens this bill on a friend's phone"
        data-link={link}
        className="mx-auto w-full max-w-[17rem]"
      >
        <path d={qr.path} />
      </svg>
      <button type="button" onClick={send} className="mx-auto block min-h-11 underline underline-offset-4">
        Send the link instead
      </button>
      <p role="status" className={status ? "text-sm" : "sr-only"}>
        {status}
      </p>
    </>
  );
}

/** Opens the bill on everyone's phone. Stays out of the way until the payer asks for it. */
export function LiveTable({
  people,
  payee,
  onPayee,
  live,
}: {
  people: Person[];
  payee: Payee;
  onPayee: (payee: Payee) => void;
  live: Live;
}) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const here = people.filter((person) => live.here.includes(person.id));
  const others = people.filter((person) => person.id !== PAYER_ID && !here.includes(person));

  useEffect(() => {
    if (!open) return sheet.current?.close();
    sheet.current?.showModal();
    // Left alone, the browser picks the UPI box, and a phone's keyboard then covers the rest.
    sheet.current?.querySelector("h2")?.focus();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="stitched mb-3 flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left font-semibold text-white outline-white"
      >
        {live.link === null
          ? "Let friends tap their own"
          : here.length === 0
            ? "Waiting for friends to scan"
            : `${here.length === 1 ? `${here[0].name} is` : `${here.length} friends are`} tapping too`}
        <svg viewBox="0 0 9 9" className="size-5 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M0 0h4v4H0zM5 0h4v4H5zM0 5h4v4H0zM5 5h1v1H5zM8 5h1v1H8zM6 6h2v1H6zM5 8h1v1H5zM8 8h1v1H8z" />
          <path d="M1.2 1.2h1.6v1.6H1.2zM6.2 1.2h1.6v1.6H6.2zM1.2 6.2h1.6v1.6H1.2z" fill="var(--color-folder)" />
        </svg>
      </button>

      <dialog
        ref={sheet}
        onClose={() => setOpen(false)}
        onClick={(event) => event.target === event.currentTarget && setOpen(false)}
        aria-labelledby="live-title"
        className="m-auto w-[min(25rem,calc(100vw-1.5rem))] bg-transparent text-ink backdrop:bg-[#2a0410]/85"
      >
        {live.link === null ? (
          <div className="bg-folder p-5 text-white">
            <h2 id="live-title" tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
              Let friends tap their own
            </h2>
            <p className="mt-2 leading-snug">
              They scan one code and tap what they had, each on their own phone. No app, no sign-in.
            </p>
            <div className="mt-5">
              <PayeeFields payee={payee} onChange={onPayee} />
            </div>
            <p className="mt-4 text-sm leading-snug text-folder-soft">
              This puts the bill, the names and your UPI ID online. Anyone with the code can see
              them, for one day or until you close the table.
            </p>
            {live.problem && (
              <p role="alert" className="mt-3 font-semibold">
                {PROBLEMS[live.problem] ?? PROBLEMS.offline}
              </p>
            )}
            <div className="mt-4 grid gap-1">
              <button
                type="button"
                disabled={live.opening}
                onClick={live.open}
                className={`${button} bg-slip text-ink outline-white`}
              >
                {live.opening ? "Setting the table..." : "Show the code"}
              </button>
              <button type="button" onClick={() => setOpen(false)} className="min-h-11 text-folder-soft">
                Not now
              </button>
            </div>
          </div>
        ) : (
          <div className="slip px-5 pt-5 text-center">
            <h2 id="live-title" tabIndex={-1} className="text-2xl leading-tight font-bold outline-none">
              Scan to tap what you had
            </h2>
            <Invite link={live.link} />
            <div aria-live="polite" className="mt-2 min-h-14">
              {here.length > 0 ? (
                <p className="flex flex-wrap items-center justify-center gap-1.5">
                  {here.map((person) => (
                    <Saunf key={person.id} person={person} />
                  ))}
                  {here.length === 1 ? "is here" : "are here"}
                </p>
              ) : (
                <p className="text-ink-soft">
                  {others.length > 0
                    ? `Waiting for ${others.length === 1 ? others[0].name : `${others.length} friends`}`
                    : "Names appear here as friends join"}
                </p>
              )}
              {live.problem && (
                <p role="alert" className="mt-1 text-sm">
                  {PROBLEMS[live.problem] ?? PROBLEMS.offline}
                </p>
              )}
            </div>
            <div className="mt-2 grid gap-1">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className={`${button} bg-folder text-white`}
              >
                Back to the bill
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (await live.close()) setOpen(false);
                }}
                className="min-h-11 text-ink-soft underline underline-offset-4"
              >
                Close the table for everyone
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
