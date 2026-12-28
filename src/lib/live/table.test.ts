import { describe, expect, it } from "vitest";
import { sampleBills } from "../bills";
import { addPerson, markSettled, newSession, removePerson, setTip, toggleItem } from "../session";
import { applyChange, changesBetween, isNothing, parseTable, type Shared } from "./table";

const bill = sampleBills[0];
const payee = { upiId: "demo@example", name: "Demo" };
const start: Shared = { bill, payee, session: newSession(bill) };
const [dosa, idli] = bill.items.map((item) => item.id);
const tap = (shared: Shared, item: string, person: string): Shared => ({
  ...shared,
  session: toggleItem(shared.session, item, [person]),
});

describe("keeping every phone in step", () => {
  it("has nothing to send when nothing changed", () => {
    expect(isNothing(changesBetween(start, start))).toBe(true);
  });

  it("sends only the tap, not the whole bill", () => {
    expect(changesBetween(start, tap(start, dosa, "you"))).toEqual({ on: [[dosa, "you"]] });
    expect(changesBetween(tap(start, dosa, "you"), start)).toEqual({ off: [[dosa, "you"]] });
  });

  it("keeps a friend's tap when the payer taps the same dish at the same time", () => {
    const mine = changesBetween(start, tap(start, dosa, "you"));
    const theirs = tap(start, dosa, "p1");
    expect(applyChange(theirs, mine).session.assignments[dosa]).toEqual(["p1", "you"]);
  });

  it("keeps a friend's tap when the payer takes themselves off that dish", () => {
    const both = tap(tap(start, dosa, "you"), dosa, "p1");
    const mine = changesBetween(tap(start, dosa, "you"), start);
    expect(applyChange(both, mine).session.assignments[dosa]).toEqual(["p1"]);
  });

  it("carries new names, the tip and settling", () => {
    let session = addPerson(start.session, "Meera");
    session = setTip(session, 5000);
    session = markSettled(session, "p1", 12_000);
    const change = changesBetween(start, { ...start, session });
    expect(change).toEqual({
      add: [{ id: "p3", name: "Meera", tone: 3 }],
      tipPaise: 5000,
      settled: { p1: 12_000 },
    });
    expect(applyChange(start, change).session).toEqual(session);
  });

  it("takes someone off with their taps, and undoes settling", () => {
    const before = { ...tap(start, idli, "p1"), session: markSettled(tap(start, idli, "p1").session, "p2", 100) };
    const after = {
      ...before,
      session: { ...removePerson(before.session, "p1"), settled: {} },
    };
    const change = changesBetween(before, after);
    expect(change).toEqual({ remove: ["p1"], settled: { p2: null } });
    const result = applyChange(before, change).session;
    expect(result.people.map(({ id }) => id)).toEqual(["you", "p2"]);
    expect(result.assignments).toEqual({});
    expect(result.settled).toEqual({});
  });

  it("does not bring back a person the payer removed while a friend was tapping", () => {
    const change = changesBetween(start, { ...start, session: removePerson(start.session, "p1") });
    expect(applyChange(tap(start, dosa, "p1"), change).session.assignments).toEqual({});
  });
});

describe("reading a table from a link", () => {
  const sent = {
    bill: JSON.parse(JSON.stringify(bill)),
    payee,
    tipPaise: 0,
    people: [
      { id: "you", name: "You", tone: 0, here: false, saysPaid: null, settled: null },
      { id: "p1", name: "Asha", tone: 1, here: true, saysPaid: 12_000, settled: null },
    ],
    picks: [
      [dosa, "p1"],
      [dosa, "you"],
    ],
  };

  it("reads a good one", () => {
    const table = parseTable(sent);
    expect(table?.here).toEqual(["p1"]);
    expect(table?.saysPaid).toEqual({ p1: 12_000 });
    expect(table?.session.assignments).toEqual({ [dosa]: ["p1", "you"] });
  });

  it.each([
    ["nothing", null],
    ["a bill with no items", { ...sent, bill: { ...sent.bill, items: [] } }],
    ["an amount that is not whole paise", { ...sent, bill: { ...sent.bill, totalPaise: 1.5 } }],
    ["a price that is text", { ...sent, bill: { ...sent.bill, items: [{ ...sent.bill.items[0], unitPaise: "9" }] } }],
    ["too many people", { ...sent, people: Array(11).fill(sent.people[0]) }],
    ["a tip below zero", { ...sent, tipPaise: -1 }],
    ["no payee", { ...sent, payee: null }],
  ])("refuses %s", (_, value) => {
    expect(parseTable(value)).toBeNull();
  });
});
