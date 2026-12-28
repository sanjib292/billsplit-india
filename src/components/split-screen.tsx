"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { lineTotal, type Bill } from "@/lib/bills";
import { formatPaise, formatPrinted } from "@/lib/money";
import {
  addPeople,
  MAX_NAME_LENGTH,
  MAX_PEOPLE,
  newSession,
  PAYER_ID,
  removePerson,
  setTip,
  shareTheRest,
  toggleItem,
  type Session,
} from "@/lib/session";
import { splitBill } from "@/lib/split";
import { useSession } from "@/lib/store";
import { Saunf, SaunfTab, toneStyle } from "./saunf";
import { TipField } from "./tip-field";
import { TopBar } from "./top-bar";

const EVERYONE = "everyone";

function AddPerson({
  session,
  focus,
  onAdd,
  onClose,
}: {
  session: Session;
  /** Only when it was opened by a tap. On arrival, Safari would scroll to it and past the bill. */
  focus: boolean;
  onAdd: (next: Session) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const added = addPeople(session, name);
    setError(added.problem);
    if (!added.problem) onAdd(added.session);
  }

  return (
    <form onSubmit={submit} onKeyDown={(event) => event.key === "Escape" && onClose()}>
      <div className="flex gap-2">
        <input
          autoFocus={focus}
          value={name}
          maxLength={MAX_PEOPLE * (MAX_NAME_LENGTH + 2)}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
          placeholder="Names, with commas"
          aria-label="Friends' names"
          aria-invalid={error !== null}
          aria-describedby={error ? "name-error" : undefined}
          autoComplete="off"
          className="min-h-11 w-full min-w-0 rounded-md bg-slip px-3 text-base text-ink outline-white placeholder:text-ink-soft"
        />
        <button
          type="submit"
          className="min-h-11 rounded-md bg-slip px-4 font-semibold text-ink outline-white"
        >
          Add
        </button>
        <button type="button" onClick={onClose} className="min-h-11 px-2 text-folder-soft">
          Cancel
        </button>
      </div>
      {error && (
        <p id="name-error" role="alert" className="mt-2 font-medium text-white">
          {error}
        </p>
      )}
    </form>
  );
}

export function SplitScreen({ bill }: { bill: Bill }) {
  const [session, update] = useSession(bill);
  const [inHand, setInHand] = useState(PAYER_ID);
  // A bill from a photo starts with only the payer on it, so ask who else was there.
  const [adding, setAdding] = useState<"on arrival" | "by tap" | null>(() =>
    bill.scanId !== undefined && session.people.length === 1 ? "on arrival" : null,
  );
  const [removed, setRemoved] = useState<{ name: string; before: Session } | null>(null);

  const { people, assignments, tipPaise } = session;
  const ids = people.map((person) => person.id);
  const split = splitBill(bill, ids, assignments, tipPaise);
  const left = split.unclaimed.itemIds.length;

  // Fall back to the payer if the person in hand was taken off the bill, here or in another tab.
  const active = people.find((person) => person.id === inHand);
  const everyone = inHand === EVERYONE;
  const marking = everyone ? ids : [active?.id ?? PAYER_ID];
  const markTone = everyone ? 8 : (active?.tone ?? 0);
  const prompt = everyone
    ? "Tap what everyone shared"
    : `Tap what ${!active || active.id === PAYER_ID ? "you" : active.name} had`;

  function change(next: (session: Session) => Session) {
    setRemoved(null);
    update(next);
  }

  return (
    <main className="mx-auto max-w-md px-4 lg:max-w-5xl">
      <TopBar back={{ href: "/", label: "All bills" }} />
      <div className="lg:grid lg:grid-cols-[27rem_1fr] lg:items-start lg:gap-14 lg:pb-16">
        <section aria-label="The bill" className="slip pt-6">
          <header className="px-5 text-center">
            <h1 className="text-2xl leading-tight font-bold">{bill.restaurant}</h1>
            <p className="mt-1 font-mono text-sm text-ink-soft">{bill.printed}</p>
            {bill.scanId === undefined ? (
              <p className="font-mono text-sm text-ink-soft">Sample bill, made-up restaurant</p>
            ) : (
              <Link
                href="/bill/photo/check"
                className="inline-flex min-h-11 items-center px-2 underline underline-offset-4"
              >
                Fix a line on this bill
              </Link>
            )}
          </header>

          <ul className="mt-5 border-t border-dashed border-ink/30">
            {bill.items.map((item) => {
              const on = people.filter((person) => assignments[item.id]?.includes(person.id));
              const marked = marking.every((id) => assignments[item.id]?.includes(id));
              return (
                <li key={item.id} className="border-b border-dashed border-ink/30">
                  <button
                    type="button"
                    aria-pressed={marked}
                    onClick={() => change((current) => toggleItem(current, item.id, marking))}
                    style={toneStyle(markTone)}
                    className="marked block min-h-16 w-full px-5 py-2.5 text-left -outline-offset-4"
                  >
                    <span className="flex justify-between gap-3 font-mono">
                      <span>
                        {item.name}
                        {item.qty > 1 && <span className="whitespace-nowrap"> x{item.qty}</span>}
                      </span>
                      <span>{formatPrinted(lineTotal(item))}</span>
                    </span>
                    <span className="mt-1.5 flex min-h-6 flex-wrap gap-1">
                      {on.length === 0 && (
                        <span className="rounded-full border border-dashed border-ink/50 px-2.5 text-sm leading-[1.375rem] text-ink-soft">
                          No one yet
                        </span>
                      )}
                      {on.length > 1 && on.length === people.length ? (
                        <span className="rounded-full bg-ink px-2.5 py-0.5 text-sm leading-5 font-medium text-white">
                          Everyone
                        </span>
                      ) : (
                        on.map((person) => <Saunf key={person.id} person={person} />)
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="px-5 pt-3">
            <dl className="font-mono text-sm">
              {[
                {
                  label: "Food",
                  paise: bill.items.reduce((total, item) => total + lineTotal(item), 0),
                },
                ...bill.charges,
              ].map((line, index) => (
                <div key={index} className="flex justify-between gap-3 py-0.5">
                  <dt>{line.label}</dt>
                  <dd>{formatPrinted(line.paise)}</dd>
                </div>
              ))}
              <div className="mt-1 flex justify-between gap-3 border-t border-ink/30 pt-2 text-base font-semibold">
                <dt>Bill total</dt>
                <dd>{formatPrinted(bill.totalPaise)}</dd>
              </div>
            </dl>

            <TipField
              tipPaise={tipPaise}
              onChange={(paise) => change((current) => setTip(current, paise))}
            />

            <div className="mt-5 flex items-baseline justify-between gap-3 border-t-2 border-ink pt-3">
              <span className="font-semibold">To split</span>
              <span className="double-width text-3xl leading-none">
                {formatPaise(split.totalPaise)}
              </span>
            </div>
            <p className="mt-3 text-sm leading-snug text-ink-soft">
              Shared items split evenly. Tax, round off and tip follow what each person ate.
            </p>
            <button
              type="button"
              onClick={() => {
                change(() => newSession(bill));
                setInHand(PAYER_ID);
                setAdding(null);
              }}
              className="mt-2 min-h-11 underline underline-offset-4"
            >
              Start this bill again
            </button>
          </div>
        </section>

        <section
          aria-label="People"
          className="sticky bottom-0 z-10 -mx-4 mt-6 bg-folder-deep px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-white shadow-[0_-8px_24px_#2a0410] lg:top-8 lg:bottom-auto lg:mx-0 lg:mt-0 lg:p-6 lg:shadow-none"
        >
          <div className="flex min-h-11 items-center justify-between gap-3">
            <h2 className="text-lg leading-tight font-semibold lg:text-3xl" aria-live="polite">
              {adding ? (people.length === 1 ? "Who was at the table?" : "Add a friend") : left === 0 ? "Every item has someone" : prompt}
            </h2>
            {active && active.id !== PAYER_ID && !adding && (
              <button
                type="button"
                onClick={() => {
                  setRemoved({ name: active.name, before: session });
                  update((current) => removePerson(current, active.id));
                  setInHand(PAYER_ID);
                }}
                className="min-h-11 shrink-0 text-folder-soft underline underline-offset-4"
              >
                Remove {active.name}
              </button>
            )}
          </div>

          {adding ? (
            <AddPerson
              session={session}
              focus={adding === "by tap"}
              onClose={() => setAdding(null)}
              onAdd={(next) => {
                change(() => next);
                const only = next.people.length === people.length + 1;
                setInHand(only ? next.people[next.people.length - 1].id : PAYER_ID);
                // Safari scrolls the bill away while names are typed. Start from the first dish.
                if (adding === "on arrival") window.scrollTo(0, 0);
                setAdding(null);
              }}
            />
          ) : (
            <div className="-mx-1 flex max-h-[11.25rem] flex-wrap gap-1.5 overflow-y-auto p-1 lg:max-h-none lg:gap-2">
              {people.map((person, index) => (
                <SaunfTab
                  key={person.id}
                  tone={person.tone}
                  selected={!everyone && (active?.id ?? PAYER_ID) === person.id}
                  onSelect={() => setInHand(person.id)}
                >
                  <span className="block font-semibold">{person.name}</span>
                  <span className="block text-sm tabular-nums">
                    {formatPaise(split.shares[index].totalPaise)}
                  </span>
                </SaunfTab>
              ))}
              {people.length > 1 && (
                <SaunfTab selected={everyone} onSelect={() => setInHand(EVERYONE)}>
                  <span className="font-semibold">Everyone</span>
                </SaunfTab>
              )}
              <button
                type="button"
                onClick={() => setAdding("by tap")}
                className="stitched min-h-11 rounded-full px-4 font-semibold"
              >
                Add friend
              </button>
            </div>
          )}

          {removed && (
            <p role="status" className="mt-2 flex items-center justify-between gap-3">
              {removed.name} is off the bill.
              <button
                type="button"
                onClick={() => change(() => removed.before)}
                className="min-h-11 px-2 font-semibold underline underline-offset-4"
              >
                Put back
              </button>
            </p>
          )}

          {adding && people.length === 1 ? null : left > 0 ? (
            <button
              type="button"
              onClick={() => change((current) => shareTheRest(current, bill))}
              className="mt-3 min-h-12 w-full rounded-md border-2 border-white px-4 text-lg font-semibold"
            >
              {left === bill.items.length
                ? "Split everything equally"
                : left === 1
                  ? "Split the last item equally"
                  : `Split the other ${left} equally`}
            </button>
          ) : (
            <Link
              href={`/bill/${bill.id}/collect`}
              className="mt-3 flex min-h-12 w-full items-center justify-center rounded-md border-2 border-white bg-slip px-4 text-lg font-semibold text-ink outline-white"
            >
              Show QR codes
            </Link>
          )}
        </section>
      </div>
    </main>
  );
}
