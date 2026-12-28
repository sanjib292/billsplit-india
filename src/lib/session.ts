import type { Bill } from "./bills";

export const PAYER_ID = "you";
export const MAX_PEOPLE = 10;
export const MAX_NAME_LENGTH = 16;
export const MAX_TIP_PAISE = 10_000_00;

export type Person = {
  id: string;
  name: string;
  /** Which sugar coated saunf colour marks this person on the bill. */
  tone: number;
};

/** Everything the payer has done with one bill. */
export type Session = {
  people: Person[];
  assignments: Record<string, string[]>;
  tipPaise: number;
  /** What each person had paid when they were marked settled, in paise. */
  settled: Record<string, number>;
};

export function newSession(bill: Bill): Session {
  return {
    people: [
      { id: PAYER_ID, name: "You", tone: 0 },
      ...bill.friends.map((name, index) => ({ id: `p${index + 1}`, name, tone: index + 1 })),
    ],
    assignments: {},
    tipPaise: bill.tipPaise,
    settled: {},
  };
}

export function nameProblem(session: Session, rawName: string): string | null {
  const name = rawName.trim();
  if (session.people.length >= MAX_PEOPLE) return `One bill can take ${MAX_PEOPLE} people.`;
  if (name === "") return "Type a name first.";
  if (name.length > MAX_NAME_LENGTH) return `Keep each name to ${MAX_NAME_LENGTH} letters.`;
  if (session.people.some((person) => person.name.toLowerCase() === name.toLowerCase())) {
    return `${name} is already on this bill. Add an initial to tell them apart.`;
  }
  return null;
}

export function addPerson(session: Session, rawName: string): Session {
  if (nameProblem(session, rawName)) return session;
  const usedNumbers = session.people.map((person) => Number(person.id.slice(1)) || 0);
  const usedTones = new Set(session.people.map((person) => person.tone));
  let tone = 0;
  while (usedTones.has(tone)) tone += 1;
  const id = `p${Math.max(...usedNumbers) + 1}`;
  return { ...session, people: [...session.people, { id, name: rawName.trim(), tone }] };
}

/** Adds one name, or several with commas between them. Adds nobody if any name has a problem. */
export function addPeople(
  session: Session,
  rawNames: string,
): { session: Session; problem: string | null } {
  const names = rawNames.split(",").filter((name) => name.trim() !== "");
  let next = session;
  for (const name of names.length > 0 ? names : [""]) {
    const problem = nameProblem(next, name);
    if (problem) return { session, problem };
    next = addPerson(next, name);
  }
  return { session: next, problem: null };
}

/** Takes someone off the bill. Items only they had go back to having no one. */
export function removePerson(session: Session, personId: string): Session {
  if (personId === PAYER_ID) return session;
  return {
    ...session,
    people: session.people.filter((person) => person.id !== personId),
    assignments: Object.fromEntries(
      Object.entries(session.assignments).map(([itemId, ids]) => [
        itemId,
        ids.filter((id) => id !== personId),
      ]),
    ),
    settled: Object.fromEntries(Object.entries(session.settled).filter(([id]) => id !== personId)),
  };
}

/** Puts these people on an item, or takes them all off if they are all on it already. */
export function toggleItem(
  session: Session,
  itemId: string,
  personIds: readonly string[],
): Session {
  const current = session.assignments[itemId] ?? [];
  const allOn = personIds.every((id) => current.includes(id));
  const next = allOn
    ? current.filter((id) => !personIds.includes(id))
    : [...new Set([...current, ...personIds])];
  return { ...session, assignments: { ...session.assignments, [itemId]: next } };
}

/** Shares every item that has no one on it between the whole table. */
export function shareTheRest(session: Session, bill: Bill): Session {
  const everyone = session.people.map((person) => person.id);
  const assignments = { ...session.assignments };
  for (const item of bill.items) {
    if (!assignments[item.id]?.length) assignments[item.id] = everyone;
  }
  return { ...session, assignments };
}

export function setTip(session: Session, tipPaise: number): Session {
  return { ...session, tipPaise };
}

export function markSettled(session: Session, personId: string, paise: number): Session {
  return { ...session, settled: { ...session.settled, [personId]: paise } };
}

export function markUnsettled(session: Session, personId: string): Session {
  return {
    ...session,
    settled: Object.fromEntries(Object.entries(session.settled).filter(([id]) => id !== personId)),
  };
}

/** Settled only counts for the amount that was paid. If the split changes later, it reopens. */
export function isSettled(session: Session, personId: string, sharePaise: number): boolean {
  return sharePaise === 0 || session.settled[personId] === sharePaise;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isPerson = (value: unknown): value is Person =>
  isRecord(value) &&
  typeof value.id === "string" &&
  typeof value.name === "string" &&
  Number.isSafeInteger(value.tone);

/** Reads a saved session. Anything missing or damaged falls back to a fresh start. */
export function parseSession(raw: string | null, bill: Bill): Session {
  const fresh = newSession(bill);
  if (raw === null) return fresh;
  try {
    const saved: unknown = JSON.parse(raw);
    if (!isRecord(saved)) return fresh;
    const { people, assignments, tipPaise, settled } = saved;
    const usable =
      Array.isArray(people) &&
      people.length <= MAX_PEOPLE &&
      people.every(isPerson) &&
      people[0]?.id === PAYER_ID &&
      new Set(people.map((person) => person.id)).size === people.length &&
      isRecord(assignments) &&
      Object.values(assignments).every(
        (ids) => Array.isArray(ids) && ids.every((id) => typeof id === "string"),
      ) &&
      Number.isSafeInteger(tipPaise) &&
      (tipPaise as number) >= 0 &&
      (tipPaise as number) <= MAX_TIP_PAISE &&
      isRecord(settled) &&
      Object.values(settled).every(Number.isSafeInteger);
    return usable ? (saved as Session) : fresh;
  } catch {
    return fresh;
  }
}
