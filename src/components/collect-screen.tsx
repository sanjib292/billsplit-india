"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { Bill } from "@/lib/bills";
import { formatPaise, formatPrinted } from "@/lib/money";
import { qrShape } from "@/lib/qr";
import {
  isSettled,
  markSettled,
  markUnsettled,
  PAYER_ID,
  shareTheRest,
  type Person,
  type Session,
} from "@/lib/session";
import { shareQr } from "@/lib/share-qr";
import { splitBill, type Share } from "@/lib/split";
import { usePayee, useSession, type Payee } from "@/lib/store";
import { DEMO_UPI_ID, paymentNote, upiIdProblem, upiLink } from "@/lib/upi";
import { SaunfTab, toneStyle } from "./saunf";
import { TopBar } from "./top-bar";

const slipButton = "min-h-12 rounded-md px-4 font-semibold";

function PayeeFields({ payee, onChange }: { payee: Payee; onChange: (payee: Payee) => void }) {
  const problem = upiIdProblem(payee.upiId);
  const isDemo = payee.upiId.trim() === DEMO_UPI_ID;
  return (
    <section aria-label="Where the money goes" className="text-white">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="font-semibold">Your UPI ID</span>
          <input
            id="upi-id"
            value={payee.upiId}
            onChange={(event) => onChange({ ...payee, upiId: event.target.value })}
            aria-invalid={problem !== null}
            aria-describedby="upi-help"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            placeholder="name@bank"
            className="mt-1 min-h-12 w-full rounded-md bg-slip px-3 text-base text-ink outline-white placeholder:text-ink-soft"
          />
        </label>
        <label className="block">
          <span className="font-semibold">Name your friends will see</span>
          <input
            value={payee.name}
            maxLength={40}
            onChange={(event) => onChange({ ...payee, name: event.target.value })}
            autoComplete="off"
            className="mt-1 min-h-12 w-full rounded-md bg-slip px-3 text-base text-ink outline-white"
          />
        </label>
      </div>
      <p
        id="upi-help"
        className="mt-2 leading-snug text-folder-soft"
        role={problem ? "alert" : undefined}
      >
        {problem ? (
          <strong className="font-semibold text-white">{problem}</strong>
        ) : isDemo ? (
          "This is a demo ID, not a real account, so do not pay it. Type your own to collect for real."
        ) : (
          "Saved on this device only."
        )}
      </p>
    </section>
  );
}

function ShareSlip({
  bill,
  person,
  share,
  payee,
  settled,
  next,
  onSettle,
  onUndo,
  onNext,
}: {
  bill: Bill;
  person: Person;
  share: Share;
  payee: Payee;
  settled: boolean;
  next: Person | undefined;
  onSettle: () => void;
  onUndo: () => void;
  onNext: () => void;
}) {
  const [status, setStatus] = useState<string | null>(null);
  const paise = share.totalPaise;
  const problem = upiIdProblem(payee.upiId);
  const link =
    paise > 0 && !problem
      ? upiLink({ ...payee, payeeName: payee.name, paise, note: paymentNote(bill.restaurant) })
      : null;
  const qr = link ? qrShape(link) : null;

  async function sendQr() {
    if (!link) return;
    try {
      const result = await shareQr({
        personName: person.name,
        paise,
        restaurant: bill.restaurant,
        upiId: payee.upiId.trim(),
        isDemo: payee.upiId.trim() === DEMO_UPI_ID,
        link,
      });
      setStatus(result === "saved" ? "QR picture saved to your downloads." : null);
    } catch {
      setStatus("This browser could not make the picture. Copy the UPI link instead.");
    }
  }

  async function copy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setStatus("UPI link copied.");
    } catch {
      setStatus("This browser blocked copying. Show the QR on your screen instead.");
    }
  }

  return (
    <section aria-label={`${person.name}'s share`} className="slip px-5 pt-5">
      <div className="text-center">
        <h2 className="text-lg font-semibold">
          {paise === 0
            ? `${person.name} has nothing to pay`
            : settled
              ? `${person.name} paid you`
              : `${person.name} owes you`}
        </h2>
        <p className="double-width mt-1 text-[2.6rem] leading-none">{formatPaise(paise)}</p>
      </div>

      {paise === 0 ? (
        <p className="mx-auto mt-4 max-w-xs text-center text-ink-soft">
          No items are marked for {person.name}. If that is wrong, go back, tap what they had, then tap{" "}
          {person.name}.
        </p>
      ) : (
        <div className="relative mx-auto mt-3 max-w-[17.5rem]">
          {qr ? (
            <svg
              viewBox={`0 0 ${qr.size} ${qr.size}`}
              shapeRendering="crispEdges"
              role="img"
              aria-label={`UPI QR for ${person.name}, ${formatPaise(paise)}`}
              data-upi={link}
              className={`w-full transition-opacity ${settled ? "opacity-10" : ""}`}
            >
              <path d={qr.path} />
            </svg>
          ) : (
            <div className="grid aspect-square place-content-center gap-3 border border-dashed border-ink/40 p-6 text-center">
              <p>The QR needs a UPI ID that works.</p>
              <button
                type="button"
                onClick={() => document.getElementById("upi-id")?.focus()}
                className={`${slipButton} bg-folder text-white`}
              >
                Fix UPI ID
              </button>
            </div>
          )}
          {settled && (
            <p className="pointer-events-none absolute inset-0 grid place-items-center">
              <span className="double-width animate-stamp -rotate-12 rounded-sm border-4 border-saunf px-4 pt-1 text-4xl text-saunf">
                Settled
              </span>
            </p>
          )}
        </div>
      )}

      {link && !settled && (
        <p className="text-center leading-snug text-ink-soft">
          Scan with any UPI app
          <br />
          <span className="break-words">Pays {payee.upiId.trim()}</span>
        </p>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        {paise === 0 || settled ? (
          <>
            {next && (
              <button
                type="button"
                onClick={onNext}
                className={`${slipButton} col-span-2 bg-folder text-white`}
              >
                Next, {next.name}
              </button>
            )}
            {paise > 0 && (
              <button
                type="button"
                onClick={onUndo}
                className="col-span-2 min-h-11 underline underline-offset-4"
              >
                Undo, {person.name} has not paid
              </button>
            )}
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onSettle}
              className={`${slipButton} col-span-2 bg-folder text-white`}
            >
              Mark {person.name} settled
            </button>
            {link && (
              <>
                <button
                  type="button"
                  onClick={sendQr}
                  className={`${slipButton} border border-ink/30`}
                >
                  Share QR
                </button>
                <button
                  type="button"
                  onClick={copy}
                  className={`${slipButton} border border-ink/30`}
                >
                  Copy UPI link
                </button>
              </>
            )}
          </>
        )}
      </div>
      <p role="status" className={status ? "mt-2 text-center text-sm" : "sr-only"}>
        {status}
      </p>

      {paise > 0 && (
        <div className="mt-5 border-t border-dashed border-ink/30 pt-3 font-mono text-sm">
          <dl>
            {share.lines.map((line) => (
              <div key={line.itemId} className="flex justify-between gap-3 py-0.5">
                <dt>
                  {line.name}
                  {line.sharedBy > 1 && (
                    <span className="text-ink-soft">, shared by {line.sharedBy}</span>
                  )}
                </dt>
                <dd>{formatPrinted(line.paise)}</dd>
              </div>
            ))}
          </dl>
          <dl className="mt-2 border-t border-dashed border-ink/30 pt-2">
            {[...share.charges, { label: "Tip", paise: share.tipPaise }]
              .filter((line) => line.paise !== 0)
              .map((line, index) => (
                <div key={index} className="flex justify-between gap-3 py-0.5">
                  <dt>{line.label}</dt>
                  <dd>{formatPrinted(line.paise)}</dd>
                </div>
              ))}
          </dl>
          <p className="mt-1 flex justify-between gap-3 border-t border-ink/30 pt-2 text-base font-semibold">
            <span>{person.name}</span>
            <span>{formatPrinted(paise)}</span>
          </p>
        </div>
      )}
    </section>
  );
}

function Ledger({
  session,
  shares,
  totalPaise,
  onToggle,
}: {
  session: Session;
  shares: Share[];
  totalPaise: number;
  onToggle: (person: Person, share: Share) => void;
}) {
  return (
    <section aria-label="Ledger" className="text-white">
      <h2 className="text-xl font-semibold">Who has settled</h2>
      <ul className="mt-2 border-t border-folder-line">
        {session.people.map((person, index) => {
          const share = shares[index];
          const settled = isSettled(session, person.id, share.totalPaise);
          const paidBefore = session.settled[person.id];
          const changed = !settled && paidBefore !== undefined;
          return (
            <li
              key={person.id}
              className="flex min-h-14 items-center gap-3 border-b border-folder-line py-1.5"
            >
              <span
                style={toneStyle(person.tone)}
                aria-hidden="true"
                className="saunf h-3 w-5 shrink-0 -rotate-12 rounded-full"
              />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-semibold">{person.name}</span>
                <span className="text-folder-soft tabular-nums">
                  {formatPaise(share.totalPaise)}
                  {changed && `, was ${formatPaise(paidBefore)} when settled`}
                </span>
              </span>
              {person.id === PAYER_ID ? (
                <span className="px-2 text-folder-soft">Paid at the table</span>
              ) : share.totalPaise === 0 ? (
                <span className="px-2 text-folder-soft">Nothing to pay</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggle(person, share)}
                  className={`min-h-11 rounded-md px-3 font-semibold ${
                    settled ? "bg-[var(--tone-1)] text-ink" : "border border-folder-line"
                  }`}
                >
                  {settled ? "Settled" : "Mark settled"}
                  <span className="sr-only">, {person.name}</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 flex justify-between gap-3 text-folder-soft tabular-nums">
        <span>Adds up to</span>
        <span>{formatPaise(totalPaise)}</span>
      </p>
      <p className="mt-3 leading-snug text-folder-soft">
        BillSplit cannot see your bank account. Mark someone settled once the money reaches you.
      </p>
    </section>
  );
}

function NothingToCollect({
  title,
  body,
  children,
}: {
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <section className="slip mt-2 max-w-md px-6 pt-7">
      <h1 className="text-2xl leading-tight font-bold">{title}</h1>
      <p className="mt-2 text-lg leading-snug text-ink-soft">{body}</p>
      <div className="mt-6 grid gap-2">{children}</div>
    </section>
  );
}

export function CollectScreen({ bill }: { bill: Bill }) {
  const [session, update] = useSession(bill);
  const [payee, setPayee] = usePayee();
  const [chosen, setChosen] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);

  const split = splitBill(
    bill,
    session.people.map((person) => person.id),
    session.assignments,
    session.tipPaise,
  );
  const billHref = `/bill/${bill.id}`;
  const friends = session.people.slice(1);
  const shareOf = (person: Person) => split.shares[session.people.indexOf(person)];
  const settledFor = (person: Person) => isSettled(session, person.id, shareOf(person).totalPaise);

  const left = split.unclaimed.itemIds.length;
  if (left > 0 || friends.length === 0) {
    const goBack = (
      <Link
        href={billHref}
        className={`${slipButton} grid place-items-center bg-folder text-white`}
      >
        {left > 0 ? "Tap who had what" : "Add friends to the bill"}
      </Link>
    );
    return (
      <main className="mx-auto max-w-md px-4 pb-10 lg:max-w-5xl">
        <TopBar back={{ href: billHref, label: "The bill" }} />
        {left > 0 ? (
          <NothingToCollect
            title={left === 1 ? "1 item has no one on it" : `${left} items have no one on them`}
            body="Every item needs someone before the shares are final."
          >
            {goBack}
            <button
              type="button"
              onClick={() => update((current) => shareTheRest(current, bill))}
              className={`${slipButton} border border-ink/30`}
            >
              {left === bill.items.length ? "Split everything equally" : "Split the rest equally"}
            </button>
          </NothingToCollect>
        ) : (
          <NothingToCollect
            title="It is only you on this bill"
            body="Add friends, then mark who had what."
          >
            {goBack}
          </NothingToCollect>
        )}
      </main>
    );
  }

  const waiting = friends.filter((person) => !settledFor(person));
  const person = friends.find(({ id }) => id === chosen) ?? waiting[0] ?? friends[0];
  const next = waiting.find(({ id }) => id !== person.id);
  const owed = waiting.reduce((total, friend) => total + shareOf(friend).totalPaise, 0);
  const lent = friends.reduce((total, friend) => total + shareOf(friend).totalPaise, 0);

  function settle(friend: Person) {
    // Stay on this person, so the stamp lands where the payer is looking.
    setChosen(friend.id);
    update((current) => markSettled(current, friend.id, shareOf(friend).totalPaise));
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-10 lg:max-w-5xl">
      <TopBar back={{ href: billHref, label: "The bill" }} />
      <div
        ref={top}
        className="scroll-mt-4 lg:grid lg:grid-cols-[27rem_1fr] lg:items-start lg:gap-14"
      >
        <div>
          <h1
            className="text-2xl leading-tight font-bold text-balance text-white"
            aria-live="polite"
          >
            {owed > 0
              ? `${formatPaise(owed)} to collect from ${waiting.length === 1 ? waiting[0].name : `${waiting.length} friends`}`
              : lent > 0
                ? `All settled. ${formatPaise(lent)} is back with you.`
                : "Nothing to collect. You had it all."}
          </h1>
          <div
            className="-mx-1 my-3 flex flex-wrap gap-1.5 p-1"
            role="group"
            aria-label="Choose a friend"
          >
            {friends.map((friend) => (
              <SaunfTab
                key={friend.id}
                tone={friend.tone}
                selected={friend.id === person.id}
                onSelect={() => setChosen(friend.id)}
              >
                <span className="font-semibold">{friend.name}</span>
                {settledFor(friend) && (
                  <svg
                    viewBox="0 0 12 12"
                    className="ml-1.5 inline size-3"
                    fill="none"
                    role="img"
                    aria-label="settled"
                  >
                    <path d="m1.5 6.5 3 3 6-7" stroke="currentColor" strokeWidth="2" />
                  </svg>
                )}
              </SaunfTab>
            ))}
          </div>
          <ShareSlip
            key={person.id}
            bill={bill}
            person={person}
            share={shareOf(person)}
            payee={payee}
            settled={settledFor(person)}
            next={next}
            onSettle={() => settle(person)}
            onUndo={() => update((current) => markUnsettled(current, person.id))}
            onNext={() => {
              if (next) setChosen(next.id);
              top.current?.scrollIntoView({ block: "start" });
            }}
          />
        </div>
        <div className="mt-8 grid gap-10 lg:mt-24">
          <PayeeFields payee={payee} onChange={setPayee} />
          <Ledger
            session={session}
            shares={split.shares}
            totalPaise={split.totalPaise}
            onToggle={(friend, share) =>
              isSettled(session, friend.id, share.totalPaise)
                ? update((current) => markUnsettled(current, friend.id))
                : settle(friend)
            }
          />
          <Link
            href="/"
            className="min-h-11 text-lg font-semibold text-white underline underline-offset-4"
          >
            Split another bill
          </Link>
        </div>
      </div>
    </main>
  );
}
