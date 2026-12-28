import { describe, expect, it } from "vitest";
import { lineTotal } from "../bills";
import { splitBill } from "../split";
import { emptyDraft, isReady, linesTotal, missingPaise, parseDraft, startDraft, toBill, type Draft } from "./draft";

const draft: Draft = startDraft(
  {
    restaurant: "REHEARSAL RASOI",
    printed: "21/12/26",
    items: [
      { name: "Butter Naan", qty: 6, paise: 33000, box: null, doubt: null },
      { name: "Half Plate Rice", qty: 3, paise: 10000, box: { x0: 1, y0: 2, x1: 3, y1: 4 }, doubt: "Look" },
    ],
    charges: [
      { label: "Discount", paise: -3000 },
      { label: "GST", paise: 2000 },
    ],
    totalPaise: 42000,
  },
  "scan-1",
);

it("compares the lines with the printed total", () => {
  expect(linesTotal(draft)).toBe(42000);
  expect(missingPaise(draft)).toBe(0);
  expect(missingPaise({ ...draft, totalPaise: 45000 })).toBe(3000);
  expect(missingPaise({ ...draft, totalPaise: null })).toBeNull();
});

it("only becomes a bill once it adds up", () => {
  expect(isReady(draft)).toBe(true);
  expect(isReady(emptyDraft("scan-2"))).toBe(false);
  expect(isReady({ ...draft, totalPaise: 1 })).toBe(false);
  expect(() => toBill({ ...draft, totalPaise: 1 })).toThrow(RangeError);
});

it("keeps the printed amount when it does not divide by the quantity", () => {
  const bill = toBill(draft);
  expect(bill.items.map(lineTotal)).toEqual([33000, 10000]);
  const split = splitBill(bill, ["you", "p1", "p2"], { i1: ["you", "p1", "p2"], i2: ["p1"] }, 0);
  expect(split.totalPaise).toBe(42000);
  expect(split.shares.reduce((total, share) => total + share.totalPaise, 0)).toBe(42000);
});

it("names a bill whose restaurant could not be read", () => {
  expect(toBill({ ...draft, restaurant: " " }).restaurant).toBe("Your bill");
});

describe("saved drafts", () => {
  it("come back the same", () => {
    expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
  });

  it.each([
    ["nothing", null],
    ["half a file", '{"scanId":'],
    ["a list", "[]"],
    ["paise with decimals", JSON.stringify({ ...draft, totalPaise: 10.5 })],
    ["a zero quantity", JSON.stringify({ ...draft, items: [{ ...draft.items[0], qty: 0 }] })],
    ["a missing name", JSON.stringify({ ...draft, items: [{ ...draft.items[0], name: null }] })],
    ["a broken box", JSON.stringify({ ...draft, items: [{ ...draft.items[0], box: { x0: 1 } }] })],
  ])("ignore %s", (_, raw) => expect(parseDraft(raw)).toBeNull());
});
