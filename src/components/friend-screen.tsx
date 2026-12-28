"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { lineTotal } from "@/lib/bills";
import { canGoLive } from "@/lib/live/api";
import type { LiveTable } from "@/lib/live/table";
import { useSeat } from "@/lib/live/use-seat";
import { formatPaise, formatPrinted } from "@/lib/money";
import { isSettled, MAX_NAME_LENGTH, PAYER_ID, type Person } from "@/lib/session";
import { shareQr } from "@/lib/share-qr";
import { splitBill, type Share } from "@/lib/split";
import { DEMO_PAYEE_NAME, DEMO_UPI_ID, paymentNote, upiIdProblem, upiLink } from "@/lib/upi";
import { Saunf, SaunfTab } from "./saunf";
import { ShareLines } from "./share-lines";

const TABLE_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function onHashChange(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
/** The table's id is after the # in the link, so it is never sent to the web server or its logs. */
const useTableId = () =>
  useSyncExternalStore(
    onHashChange,
    () => window.location.hash.slice(1).toLowerCase(),
    () => null,
  );

function Note({ title, body }: { title: string; body: string }) {
  return (
    <section className="slip mt-6 px-6 pt-7">
      <h1 className="text-2xl leading-tight font-bold">{title}</h1>
      <p className="mt-2 text-lg leading-snug text-ink-soft">{body}</p>
      <Link
        href="/"
        className="mt-6 grid min-h-12 place-items-center rounded-md bg-folder px-4 font-semibold text-white"
      >
        Split a bill of your own
      </Link>
    </section>
  );
}

const payerName = (table: LiveTable) => {
  const name = table.payee.name.trim();
  return name === "" || name === DEMO_PAYEE_NAME ? "Your friend" : name;
};

function PickName({
  table,
  problem,
  onJoin,
}: {
  table: LiveTable;
  problem: string | null;
  onJoin: (who: { person: string } | { name: string }) => Promise<void>;
}) {
  const [name, setName] = useState("");
  /** The name being joined with. A weak signal can take seconds, so the tap has to show. */
  const [joining, setJoining] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const free = table.session.people.filter(
    (person) => person.id !== PAYER_ID && !table.here.includes(person.id),
  );

  async function join(who: { person: string } | { name: string }) {
    if (joining !== null) return;
    setJoining("person" in who ? who.person : who.name);
    await onJoin(who);
    setJoining(null);
  }

  return (
    <section className="text-white">
      <h1 className="text-3xl leading-tight font-bold text-balance">
        {payerName(table)} paid at {table.bill.restaurant}
      </h1>
      <p className="mt-2 text-lg leading-snug text-folder-soft">
        Tap what you had, and see exactly what you owe.
      </p>
      {free.length > 0 && (
        <>
          <h2 className="mt-7 text-lg font-semibold">Which one are you?</h2>
          <div className="mt-2 flex flex-wrap gap-2">
            {free.map((person) => (
              <SaunfTab
                key={person.id}
                tone={person.tone}
                selected={joining === person.id}
                onSelect={() => join({ person: person.id })}
              >
                {person.name}
              </SaunfTab>
            ))}
          </div>
        </>
      )}
      <form
        className="mt-7"
        onSubmit={(event) => {
          event.preventDefault();
          if (name.trim() === "") setError("Type your name first.");
          else void join({ name: name.trim() });
        }}
      >
        <label className="block">
          <span className="text-lg font-semibold">{free.length > 0 ? "Not there?" : "Your name"}</span>
          <span className="mt-2 flex gap-2">
            <input
              value={name}
              maxLength={MAX_NAME_LENGTH}
              onChange={(event) => {
                setName(event.target.value);
                setError(null);
              }}
              placeholder={free.length > 0 ? "Type your name" : undefined}
              aria-label="Your name"
              autoComplete="given-name"
              className="min-h-12 w-full min-w-0 rounded-md bg-slip px-3 text-base text-ink outline-white placeholder:text-ink-soft"
            />
            <button
              type="submit"
              className="min-h-12 shrink-0 rounded-md bg-slip px-5 font-semibold text-ink outline-white"
            >
              Join
            </button>
          </span>
        </label>
        <p role="status" className={joining === null ? "sr-only" : "mt-3 text-folder-soft"}>
          {joining !== null && "Joining the table..."}
        </p>
        {joining === null && (error ?? problem) && (
          <p role="alert" className="mt-3 font-semibold">
            {error ?? problem}
          </p>
        )}
      </form>
    </section>
  );
}

function PayPanel({
  table,
  me,
  share,
  left,
  onPaid,
}: {
  table: LiveTable;
  me: Person;
  share: Share;
  left: number;
  onPaid: (paise: number) => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const paise = share.totalPaise;
  const payer = payerName(table);
  const isDemo = table.payee.upiId.trim() === DEMO_UPI_ID;
  const settled = paise > 0 && isSettled(table.session, me.id, paise);
  const told = table.saysPaid[me.id] === paise;
  const paidBefore = table.session.settled[me.id] ?? table.saysPaid[me.id];

  if (share.lines.length === 0) {
    return (
      <>
        <h2 className="text-xl leading-tight font-semibold">What did you have, {me.name}?</h2>
        <p className="mt-0.5 text-folder-soft">Tap every dish you ate or shared.</p>
      </>
    );
  }

  const amount = (
    <h2 className="flex items-baseline justify-between gap-3 font-semibold">
      <span className="text-lg">{left > 0 ? "Your share so far" : "Your share"}</span>
      <span className="double-width text-3xl leading-none">{formatPaise(paise)}</span>
    </h2>
  );
  if (left > 0) {
    return (
      <>
        {amount}
        <p className="mt-1.5 text-folder-soft">
          {left === 1 ? "1 dish still has" : `${left} dishes still have`} no one. You can pay once
          every dish has someone.
        </p>
      </>
    );
  }
  if (settled) {
    return (
      <>
        {amount}
        <p className="mt-1.5 text-folder-soft">Settled. {payer} has your money.</p>
      </>
    );
  }
  if (paidBefore !== undefined && paidBefore !== paise) {
    return (
      <>
        {amount}
        <p className="mt-1.5 text-folder-soft">
          You paid {formatPaise(paidBefore)} before the bill changed. Settle the difference with{" "}
          {payer}, not the whole amount again.
        </p>
      </>
    );
  }
  if (isDemo || upiIdProblem(table.payee.upiId)) {
    return (
      <>
        {amount}
        <p className="mt-1.5 text-folder-soft">
          {isDemo
            ? "This table uses a demo UPI ID, so there is nothing real to pay."
            : `${payer} has not added a working UPI ID yet. The pay button appears here once they do.`}
        </p>
      </>
    );
  }

  const link = upiLink({
    ...table.payee,
    payeeName: table.payee.name,
    paise,
    note: paymentNote(table.bill.restaurant),
  });

  async function saveQr() {
    try {
      const result = await shareQr({
        personName: me.name,
        paise,
        restaurant: table.bill.restaurant,
        upiId: table.payee.upiId.trim(),
        isDemo,
        link,
      });
      if (result === "saved") setStatus("QR picture saved. Open it from your UPI app's scanner.");
      setOpened(true);
    } catch {
      setStatus("This browser could not make the picture.");
    }
  }

  return (
    <>
      {amount}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <a
          href={link}
          onClick={() => setOpened(true)}
          className="col-span-2 grid min-h-12 place-items-center rounded-md bg-slip px-4 text-lg font-semibold text-ink outline-white"
        >
          Pay {payer}
        </a>
        <button
          type="button"
          onClick={saveQr}
          className={`min-h-11 rounded-md bg-white/10 px-3 font-semibold ${opened && !told ? "" : "col-span-2"}`}
        >
          Get the QR picture
        </button>
        {opened && !told && (
          <button
            type="button"
            onClick={() => onPaid(paise)}
            className="min-h-11 rounded-md bg-white/10 px-3 font-semibold"
          >
            I have paid
          </button>
        )}
      </div>
      <p role="status" className="mt-2 text-sm leading-snug text-folder-soft">
        {told
          ? `${payer} knows you paid, and will mark it settled once the money is there.`
          : (status ?? `Pays ${table.payee.upiId.trim()}`)}
      </p>
    </>
  );
}

function TheirBill({
  table,
  me,
  offline,
  onTap,
  onPaid,
}: {
  table: LiveTable;
  me: Person;
  offline: boolean;
  onTap: (item: string, on: boolean) => void;
  onPaid: (paise: number) => void;
}) {
  const { bill, session } = table;
  const { assignments } = session;
  // On this phone, "you" is the friend holding it, not the payer.
  const people = session.people.map((person) =>
    person.id === PAYER_ID ? { ...person, name: payerName(table) } : person,
  );
  const split = splitBill(bill, people.map(({ id }) => id), assignments, session.tipPaise);
  const share = split.shares[people.findIndex(({ id }) => id === me.id)];

  return (
    <>
      <section aria-label="The bill" className="slip pt-6">
        <header className="px-5 text-center">
          <h1 className="text-2xl leading-tight font-bold">{bill.restaurant}</h1>
          <p className="mt-1 font-mono text-sm text-ink-soft">{bill.printed}</p>
        </header>
        <ul className="mt-5 border-t border-dashed border-ink/30">
          {bill.items.map((item) => {
            const names = people.filter(({ id }) => assignments[item.id]?.includes(id));
            const mine = assignments[item.id]?.includes(me.id) ?? false;
            return (
              <li key={item.id} className="border-b border-dashed border-ink/30">
                <button
                  type="button"
                  aria-pressed={mine}
                  onClick={() => onTap(item.id, !mine)}
                  className={`flex min-h-17 w-full items-center gap-3 px-5 py-2 text-left -outline-offset-4 transition-colors ${
                    mine ? "bg-folder-deep text-white" : ""
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${
                      mine ? "border-white bg-white text-ink" : "border-ink/40"
                    }`}
                  >
                    {mine && (
                      <svg viewBox="0 0 16 12" className="h-3 w-4">
                        <path d="m2 6 4 4 8-8" fill="none" stroke="currentColor" strokeWidth="2.5" />
                      </svg>
                    )}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="flex justify-between gap-3 font-mono">
                      <span>
                        {item.name}
                        {item.qty > 1 && <span className="whitespace-nowrap"> x{item.qty}</span>}
                      </span>
                      <span>{formatPrinted(lineTotal(item))}</span>
                    </span>
                    {names.length > 0 && (
                      <span className="flex flex-wrap gap-1">
                        {names.map((person) => (
                          <Saunf key={person.id} person={person} />
                        ))}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <div className="px-5 pt-2">
          {share.lines.length > 0 && <ShareLines name={me.name} share={share} />}
          <p className="mt-4 text-sm leading-snug text-ink-soft">
            Shared dishes split evenly. Tax and tip follow what each person ate.
          </p>
        </div>
      </section>
      <section
        aria-label="Your share"
        aria-live="polite"
        className="sticky bottom-0 z-10 -mx-4 mt-6 bg-folder-deep px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-white tabular-nums shadow-[0_-8px_24px_#2a0410]"
      >
        {offline && <p className="mb-1 text-sm">No signal. Your taps are kept and sent later.</p>}
        <PayPanel
          table={table}
          me={me}
          share={share}
          left={split.unclaimed.itemIds.length}
          onPaid={onPaid}
        />
      </section>
    </>
  );
}

const JOIN_PROBLEMS: Record<string, string> = {
  taken: "Someone already has that name. Add an initial to tell you apart.",
  full: "This bill already has 10 people on it.",
  gone: "You were taken off this bill. Join again if that was a mistake.",
  offline: "No answer from the table. Check your signal and try again.",
};

function Seat({ id }: { id: string }) {
  const { table, me, problem, join, tap, paid } = useSeat(id);
  if (problem === "closed") {
    return (
      <Note
        title="This table is closed"
        body="The bill is no longer here. Ask your friend to open it again for a new code."
      />
    );
  }
  if (!table) {
    return (
      <p role="status" className="mt-16 text-center text-xl text-folder-soft">
        {problem === "offline" ? "No answer yet. Trying again." : "Getting the bill..."}
      </p>
    );
  }
  const person = table.session.people.find((one) => one.id === me);
  return person ? (
    <TheirBill table={table} me={person} offline={problem === "offline"} onTap={tap} onPaid={paid} />
  ) : (
    <PickName table={table} problem={problem && (JOIN_PROBLEMS[problem] ?? null)} onJoin={join} />
  );
}

/** What a friend sees after scanning the payer's code. */
export function FriendScreen() {
  const id = useTableId();
  return (
    <main className="mx-auto max-w-md px-4">
      <p className="flex min-h-17 items-center justify-end font-semibold text-white">
        <Link href="/">BillSplit India</Link>
      </p>
      {id === null ? null : canGoLive && TABLE_ID.test(id) ? (
        <Seat key={id} id={id} />
      ) : (
        <Note
          title="This link is not complete"
          body="Scan the code on your friend's phone again, or ask them to send the whole link."
        />
      )}
    </main>
  );
}
