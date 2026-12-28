"use client";

import Link from "next/link";
import { useState } from "react";
import { lineTotal, type Bill, type BillItem } from "@/lib/bills";
import { canGoLive } from "@/lib/live/api";
import { useHost } from "@/lib/live/use-host";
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
  type Person,
  type Session,
} from "@/lib/session";
import { splitBill } from "@/lib/split";
import { LiveTable } from "./live-table";
import { Saunf, SaunfDot, SaunfTab } from "./saunf";
import { TipField } from "./tip-field";
import { TopBar } from "./top-bar";

/** Adds friends to the table, and takes them off it. */
function EditNames({
  session,
  focus,
  onAdd,
  onRemove,
  onClose,
}: {
  session: Session;
  /** Only when it was opened by a tap. On arrival, Safari would scroll to it and past the bill. */
  focus: boolean;
  onAdd: (next: Session) => void;
  onRemove: (person: Person) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const friends = session.people.filter((person) => person.id !== PAYER_ID);

  function add() {
    const added = addPeople(session, name);
    setError(added.problem);
    if (!added.problem) onAdd(added.session);
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        add();
      }}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="mt-2"
    >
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
        <button
          type="button"
          onClick={name.trim() === "" ? onClose : add} // A name still in the box counts.
          className="min-h-11 px-2 text-folder-soft"
        >
          Done
        </button>
      </div>
      {error && (
        <p id="name-error" role="alert" className="mt-2 font-medium text-white">
          {error}
        </p>
      )}
      {friends.length > 0 && (
        <ul className="-mx-1 mt-2 flex max-h-[7.5rem] flex-wrap gap-1.5 overflow-y-auto p-1 lg:max-h-none">
          {friends.map((person) => (
            <li key={person.id}>
              <button
                type="button"
                aria-label={`Remove ${person.name}`}
                onClick={() => onRemove(person)}
                className="flex min-h-11 items-center gap-2 rounded-full bg-white/10 px-3.5 font-semibold outline-white hover:bg-white/20"
              >
                <SaunfDot tone={person.tone} />
                {person.name}
                <span aria-hidden="true" className="text-xl leading-none text-folder-soft">
                  ×
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

/** Brings an item into view, clear of the panel at the bottom of a phone. */
function showItem(id: string) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  document
    .getElementById(`item-${id}`)
    ?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
}

export function SplitScreen({ bill }: { bill: Bill }) {
  const { session, update, payee, setPayee, live } = useHost(bill);
  /** The item the payer chose. Until they choose, the first one with no one on it is asked about. */
  const [picked, setPicked] = useState<string | null>(null);
  // A bill from a photo starts with only the payer on it, so ask who else was there.
  const [editing, setEditing] = useState<"on arrival" | "by tap" | null>(() =>
    bill.scanId !== undefined && session.people.length === 1 ? "on arrival" : null,
  );
  const [removed, setRemoved] = useState<{ name: string; before: Session } | null>(null);

  const { people, assignments, tipPaise } = session;
  const ids = people.map((person) => person.id);
  const split = splitBill(bill, ids, assignments, tipPaise);
  const left = split.unclaimed.itemIds.length;
  const isLeft = (item: BillItem) => split.unclaimed.itemIds.includes(item.id);
  const eaters = (item: BillItem) =>
    people.filter((person) => assignments[item.id]?.includes(person.id));

  const asked = editing
    ? undefined
    : (bill.items.find((item) => item.id === picked) ?? bill.items.find(isLeft));
  const on = asked ? eaters(asked) : [];
  const place = asked ? bill.items.indexOf(asked) : 0;
  const next = [...bill.items.slice(place + 1), ...bill.items.slice(0, place)].find(isLeft);

  function change(next: (session: Session) => Session) {
    setRemoved(null);
    update(next);
  }

  function ask(item: BillItem) {
    setRemoved(null);
    setEditing(null);
    setPicked(item.id);
    showItem(item.id);
  }

  /** Puts people on the item being asked about, and stays on it, since more may have shared it. */
  function mark(item: BillItem, personIds: readonly string[]) {
    setPicked(item.id);
    change((current) => toggleItem(current, item.id, personIds));
  }

  const heading = editing
    ? "Who was at the table?"
    : asked
      ? `Who had ${asked.name}?`
      : "Every item has someone";
  const each = asked && formatPaise(Math.round(lineTotal(asked) / Math.max(on.length, 1)));
  const hint = editing
    ? null
    : !asked
      ? "Tap an item to change who had it."
      : on.length === 0
        ? "Tap everyone who had it."
        : on.length > 1
          ? `${each} each`
          : `${each} for ${on[0].id === PAYER_ID ? "you" : on[0].name}`;

  return (
    <main className="mx-auto max-w-md px-4 lg:max-w-5xl">
      <TopBar back={{ href: "/", label: "All bills" }} />
      <div className="lg:grid lg:grid-cols-[27rem_1fr] lg:items-start lg:gap-14 lg:pb-16">
        <div>
        {canGoLive && <LiveTable people={session.people} payee={payee} onPayee={setPayee} live={live} />}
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

          {/* Every row has room for names from the start. When rows grew, the bill jumped on each tap,
              and Safari left parts of the panel below unpainted. */}
          <ul className="mt-5 border-t border-dashed border-ink/30">
            {bill.items.map((item) => {
              const names = eaters(item);
              const open = item === asked;
              return (
                <li key={item.id} className="border-b border-dashed border-ink/30">
                  <button
                    id={`item-${item.id}`}
                    type="button"
                    aria-pressed={open}
                    onClick={() => ask(item)}
                    className={`relative flex min-h-17 w-full flex-col items-stretch justify-center gap-1 scroll-mt-4 scroll-mb-[23rem] px-5 py-2 text-left -outline-offset-4 transition-colors lg:scroll-mb-4 ${
                      open ? "bg-folder-deep text-white" : ""
                    }`}
                  >
                    <span className="flex justify-between gap-3 font-mono">
                      <span>
                        {item.name}
                        {item.qty > 1 && <span className="whitespace-nowrap"> x{item.qty}</span>}
                      </span>
                      <span>{formatPrinted(lineTotal(item))}</span>
                    </span>
                    {names.length === 0 ? (
                      <span className="sr-only">No one yet</span>
                    ) : (
                      <span className="flex flex-wrap gap-1">
                        {names.length > 1 && names.length === people.length ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-sm leading-5 font-medium ${
                              open ? "bg-slip text-ink" : "bg-ink text-white"
                            }`}
                          >
                            Everyone
                          </span>
                        ) : (
                          names.map((person) => <Saunf key={person.id} person={person} />)
                        )}
                      </span>
                    )}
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
              onClick={async () => {
                await live.close(); // Friends' taps would come straight back.
                change(() => newSession(bill));
                setPicked(null);
                setEditing(null);
              }}
              className="mt-2 min-h-11 underline underline-offset-4"
            >
              Start this bill again
            </button>
          </div>
        </section>
        </div>

        <section
          aria-label="People"
          className="sticky bottom-0 z-10 -mx-4 mt-6 bg-folder-deep px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] text-white shadow-[0_-8px_24px_#2a0410] lg:top-8 lg:bottom-auto lg:mx-0 lg:mt-0 lg:p-6 lg:shadow-none"
        >
          <div className="flex items-start justify-between gap-3">
            <div aria-live="polite">
              <h2 className="text-lg leading-tight font-semibold text-balance lg:text-3xl">
                {heading}
              </h2>
              {hint && <p className="mt-0.5 text-folder-soft tabular-nums">{hint}</p>}
            </div>
            {asked && next && (
              <button
                type="button"
                onClick={() => ask(next)}
                className={`min-h-11 shrink-0 rounded-md px-4 font-semibold outline-white ${
                  on.length > 0 ? "bg-slip text-ink" : "bg-white/10 text-white"
                }`}
              >
                Next item
              </button>
            )}
          </div>

          {editing ? (
            <EditNames
              session={session}
              focus={editing === "by tap"}
              onClose={() => setEditing(null)}
              onAdd={(added) => {
                change(() => added);
                // Safari scrolls the bill away while names are typed. Start from the first dish.
                if (editing === "on arrival") window.scrollTo(0, 0);
                setEditing(null);
              }}
              onRemove={(person) => {
                setRemoved({ name: person.name, before: session });
                update((current) => removePerson(current, person.id));
              }}
            />
          ) : asked ? (
            <div
              role="group"
              aria-label={heading}
              className="-mx-1 mt-2 flex max-h-[11.25rem] flex-wrap gap-1.5 overflow-y-auto p-1 lg:max-h-none lg:gap-2"
            >
              {people.map((person) => (
                <SaunfTab
                  key={person.id}
                  tone={person.tone}
                  tick
                  selected={on.includes(person)}
                  onSelect={() => mark(asked, [person.id])}
                >
                  {person.name}
                </SaunfTab>
              ))}
              {people.length > 1 && (
                <SaunfTab
                  selected={on.length === people.length}
                  onSelect={() => mark(asked, ids)}
                >
                  Everyone
                </SaunfTab>
              )}
              <button
                type="button"
                onClick={() => setEditing("by tap")}
                className="min-h-11 px-1 text-folder-soft underline underline-offset-4"
              >
                Edit names
              </button>
            </div>
          ) : (
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5">
              {people.map((person, index) => (
                <li key={person.id} className="flex items-center gap-2 tabular-nums">
                  <SaunfDot tone={person.tone} />
                  {person.name} {formatPaise(split.shares[index].totalPaise)}
                </li>
              ))}
            </ul>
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

          {editing ? null : left > 0 ? (
            <button
              type="button"
              onClick={() => {
                setPicked(null);
                change((current) => shareTheRest(current, bill));
              }}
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
