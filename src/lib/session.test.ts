import { describe, expect, it } from "vitest";
import { sampleBills } from "./bills";
import {
  addPeople,
  addPerson,
  isSettled,
  markSettled,
  markUnsettled,
  MAX_PEOPLE,
  nameProblem,
  newSession,
  parseSession,
  PAYER_ID,
  removePerson,
  shareTheRest,
  toggleItem,
} from "./session";

const bill = sampleBills[0];
const start = newSession(bill);

describe("people", () => {
  it("starts with the payer first and the sample friends", () => {
    expect(start.people.map((person) => person.name)).toEqual(["You", "Asha", "Kabir"]);
    expect(start.people[0].id).toBe(PAYER_ID);
  });

  it("adds several names at once, or none if one of them is a problem", () => {
    const { session, problem } = addPeople(start, "Zoya, Imran ,, Tenzin");
    expect(problem).toBeNull();
    expect(session.people.slice(start.people.length).map((person) => person.name)).toEqual([
      "Zoya",
      "Imran",
      "Tenzin",
    ]);
    expect(new Set(session.people.map((person) => person.id)).size).toBe(session.people.length);
    expect(addPeople(start, "Zoya, Imran, zoya")).toEqual({
      session: start,
      problem: expect.stringMatching(/already on this bill/),
    });
  });

  it("adds someone with their own id and colour", () => {
    const next = addPerson(start, "  Zoya ");
    expect(next.people.at(-1)).toEqual({ id: "p3", name: "Zoya", tone: 3 });
  });

  it("reuses a freed colour", () => {
    const next = addPerson(removePerson(start, "p1"), "Zoya");
    expect(next.people.at(-1)).toEqual({ id: "p3", name: "Zoya", tone: 1 });
  });

  it("explains names it cannot take", () => {
    expect(nameProblem(start, " ")).toMatch(/Type a name/);
    expect(addPeople(start, " , ").problem).toMatch(/Type a name/);
    expect(nameProblem(start, "asha")).toMatch(/already on this bill/);
    expect(nameProblem(start, "x".repeat(17))).toMatch(/16 letters/);
    expect(addPerson(start, "asha")).toBe(start);
  });

  it("stops at the limit", () => {
    let full = start;
    for (let index = 0; index < 20; index += 1) full = addPerson(full, `Friend ${index}`);
    expect(full.people).toHaveLength(MAX_PEOPLE);
    expect(new Set(full.people.map((person) => person.tone)).size).toBe(MAX_PEOPLE);
    expect(nameProblem(full, "One more")).toMatch(/10 people/);
  });

  it("removes someone from their items and the ledger, but never the payer", () => {
    let session = toggleItem(start, "medu-vada", ["p1", "p2"]);
    session = markSettled(session, "p1", 100);
    const next = removePerson(session, "p1");
    expect(next.assignments["medu-vada"]).toEqual(["p2"]);
    expect(next.settled).toEqual({});
    expect(removePerson(session, PAYER_ID)).toBe(session);
  });
});

describe("items", () => {
  it("puts a person on an item and takes them off again", () => {
    const on = toggleItem(start, "medu-vada", ["p1"]);
    expect(on.assignments["medu-vada"]).toEqual(["p1"]);
    expect(toggleItem(on, "medu-vada", ["p1"]).assignments["medu-vada"]).toEqual([]);
  });

  it("fills in everyone before it clears everyone", () => {
    const everyone = start.people.map((person) => person.id);
    const one = toggleItem(start, "medu-vada", ["p1"]);
    const all = toggleItem(one, "medu-vada", everyone);
    expect(new Set(all.assignments["medu-vada"])).toEqual(new Set(everyone));
    expect(toggleItem(all, "medu-vada", everyone).assignments["medu-vada"]).toEqual([]);
  });

  it("shares only the items that have no one", () => {
    const next = shareTheRest(toggleItem(start, "medu-vada", ["p1"]), bill);
    expect(next.assignments["medu-vada"]).toEqual(["p1"]);
    expect(next.assignments["masala-dosa"]).toEqual(["you", "p1", "p2"]);
    expect(Object.keys(next.assignments)).toHaveLength(bill.items.length);
  });
});

describe("settling", () => {
  it("counts only for the amount that was paid", () => {
    const session = markSettled(start, "p1", 5000);
    expect(isSettled(session, "p1", 5000)).toBe(true);
    expect(isSettled(session, "p1", 5100)).toBe(false);
    expect(isSettled(markUnsettled(session, "p1"), "p1", 5000)).toBe(false);
  });

  it("treats a zero share as nothing to settle", () => {
    expect(isSettled(start, "p1", 0)).toBe(true);
  });
});

describe("saved sessions", () => {
  it("comes back the same", () => {
    const session = markSettled(shareTheRest(addPerson(start, "Zoya"), bill), "p1", 100);
    expect(parseSession(JSON.stringify(session), bill)).toEqual(session);
  });

  it.each([
    null,
    "",
    "not json",
    "null",
    "[]",
    "{}",
    JSON.stringify({ ...start, people: [] }),
    JSON.stringify({ ...start, people: [{ id: "you" }] }),
    JSON.stringify({ ...start, people: [start.people[0], start.people[0]] }),
    JSON.stringify({ ...start, assignments: { "medu-vada": "p1" } }),
    JSON.stringify({ ...start, tipPaise: 1.5 }),
    JSON.stringify({ ...start, tipPaise: -1 }),
    JSON.stringify({ ...start, settled: { p1: "yes" } }),
  ])("falls back to a fresh start for %j", (raw) => {
    expect(parseSession(raw, bill)).toEqual(start);
  });
});
