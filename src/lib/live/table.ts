import type { Bill } from "../bills";
import { MAX_PEOPLE, type Person, type Session } from "../session";

/**
 * A live table: the same bill on everyone's phone. Plain functions, so the rules about who wins when
 * two people tap at once can be tested without a network.
 */
export type Payee = { upiId: string; name: string };

/** What the payer keeps in step with the table: the bill, where to pay, and who had what. */
export type Shared = { bill: Bill; payee: Payee; session: Session };

export type LiveTable = Shared & {
  /** Friends who opened the bill on their own phone. */
  here: string[];
  /** What each friend says they have paid, in paise. Only the payer can call it settled. */
  saysPaid: Record<string, number>;
};

type Pick = [itemId: string, personId: string];

/** Only what is different, so sending it can never undo a tap from someone else's phone. */
export type Change = {
  bill?: Bill;
  payee?: Payee;
  tipPaise?: number;
  add?: Person[];
  remove?: string[];
  on?: Pick[];
  off?: Pick[];
  settled?: Record<string, number | null>;
};

export const isNothing = (change: Change) => Object.keys(change).length === 0;

export const picksOf = ({ assignments, people }: Session): Pick[] =>
  Object.entries(assignments).flatMap(([itemId, ids]) =>
    ids.filter((id) => people.some((person) => person.id === id)).map((id): Pick => [itemId, id]),
  );

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function changesBetween(before: Shared, after: Shared): Change {
  const change: Change = {};
  if (!same(before.bill, after.bill)) change.bill = after.bill;
  if (!same(before.payee, after.payee)) change.payee = after.payee;

  const [was, now] = [before.session, after.session];
  if (was.tipPaise !== now.tipPaise) change.tipPaise = now.tipPaise;

  const ids = (session: Session) => new Set(session.people.map((person) => person.id));
  const [wasIds, nowIds] = [ids(was), ids(now)];
  const add = now.people.filter((person) => !wasIds.has(person.id));
  const remove = was.people.filter((person) => !nowIds.has(person.id)).map((person) => person.id);
  if (add.length > 0) change.add = add;
  if (remove.length > 0) change.remove = remove;

  const key = (pick: Pick) => pick.join("\n");
  const [wasPicks, nowPicks] = [picksOf(was), picksOf(now)];
  const [hadPicks, hasPicks] = [new Set(wasPicks.map(key)), new Set(nowPicks.map(key))];
  const on = nowPicks.filter((pick) => !hadPicks.has(key(pick)));
  // Someone who left takes their taps with them.
  const off = wasPicks.filter((pick) => !hasPicks.has(key(pick)) && nowIds.has(pick[1]));
  if (on.length > 0) change.on = on;
  if (off.length > 0) change.off = off;

  const settled = Object.fromEntries(
    [...nowIds]
      .filter((id) => was.settled[id] !== now.settled[id])
      .map((id) => [id, now.settled[id] ?? null]),
  );
  if (Object.keys(settled).length > 0) change.settled = settled;
  return change;
}

/** Puts a change on top of what the table says now. */
export function applyChange(shared: Shared, change: Change): Shared {
  const { session } = shared;
  const gone = new Set(change.remove ?? []);
  const known = new Set(session.people.map((person) => person.id));
  const people = [
    ...session.people.filter((person) => !gone.has(person.id)),
    ...(change.add ?? []).filter((person) => !known.has(person.id)),
  ].slice(0, MAX_PEOPLE);
  const isHere = (id: string) => people.some((person) => person.id === id);

  const assignments: Session["assignments"] = {};
  for (const [itemId, ids] of Object.entries(session.assignments)) {
    const kept = ids.filter(
      (id) => isHere(id) && !change.off?.some(([item, person]) => item === itemId && person === id),
    );
    if (kept.length > 0) assignments[itemId] = kept;
  }
  for (const [itemId, id] of change.on ?? []) {
    const current = assignments[itemId] ?? [];
    if (isHere(id) && !current.includes(id)) assignments[itemId] = [...current, id];
  }

  const settled = Object.fromEntries(
    Object.entries({ ...session.settled, ...change.settled }).filter(
      (entry): entry is [string, number] => entry[1] !== null && isHere(entry[0]),
    ),
  );
  return {
    bill: change.bill ?? shared.bill,
    payee: change.payee ?? shared.payee,
    session: { people, assignments, tipPaise: change.tipPaise ?? session.tipPaise, settled },
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isPaise = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Math.abs(value as number) < 1e12;
const isLine = (value: unknown) => isRecord(value) && isText(value.label) && isPaise(value.paise);
const isItem = (value: unknown) =>
  isRecord(value) &&
  isText(value.id) &&
  isText(value.name) &&
  isPaise(value.qty) &&
  isPaise(value.unitPaise) &&
  (value.linePaise === undefined || isPaise(value.linePaise));

function isBill(value: unknown): value is Bill {
  if (!isRecord(value)) return false;
  const { items, charges, friends } = value;
  return (
    [value.id, value.restaurant, value.occasion, value.printed].every(isText) &&
    Array.isArray(items) &&
    items.length > 0 &&
    items.every(isItem) &&
    Array.isArray(charges) &&
    charges.every(isLine) &&
    Array.isArray(friends) &&
    friends.every(isText) &&
    isPaise(value.totalPaise) &&
    isPaise(value.tipPaise) &&
    (value.scanId === undefined || isText(value.scanId))
  );
}

/** Reads what the database sent. A link can come from anyone, so nothing in it is trusted. */
export function parseTable(value: unknown): LiveTable | null {
  if (!isRecord(value) || !isBill(value.bill) || !isRecord(value.payee)) return null;
  const { bill, payee, tipPaise, people, picks } = value;
  if (!isText(payee.upiId) || !isText(payee.name) || !isPaise(tipPaise) || tipPaise < 0) return null;
  if (!Array.isArray(people) || people.length === 0 || people.length > MAX_PEOPLE) return null;
  if (!people.every((one) => isRecord(one) && isText(one.id) && isText(one.name) && isPaise(one.tone))) {
    return null;
  }
  if (!Array.isArray(picks) || !picks.every((pick) => Array.isArray(pick) && pick.every(isText))) {
    return null;
  }
  const amounts = (field: string) =>
    Object.fromEntries(
      people.filter((one) => isPaise(one[field])).map((one) => [one.id as string, one[field] as number]),
    );
  const assignments: Session["assignments"] = {};
  for (const [itemId, personId] of picks as Pick[]) (assignments[itemId] ??= []).push(personId);
  return {
    bill,
    payee: { upiId: payee.upiId, name: payee.name },
    session: {
      people: people.map(({ id, name, tone }) => ({ id, name, tone })),
      assignments,
      tipPaise,
      settled: amounts("settled"),
    },
    here: people.filter((one) => one.here === true).map((one) => one.id),
    saysPaid: amounts("saysPaid"),
  };
}
