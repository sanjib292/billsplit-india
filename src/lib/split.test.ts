import { describe, expect, it } from "vitest";
import { lineTotal, sampleBills, type Bill } from "./bills";
import { allocate, splitBill, type Split } from "./split";

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);
const item = (id: string, unitPaise: number, qty = 1) => ({ id, name: id, qty, unitPaise });
const totals = (split: Split) => split.shares.map((share) => share.totalPaise);

describe("allocate", () => {
  it("splits evenly when it divides", () => {
    expect(allocate(900, [1, 1, 1])).toEqual([300, 300, 300]);
  });

  it("gives the odd paisa to the first person on a tie", () => {
    expect(allocate(10000, [1, 1, 1])).toEqual([3334, 3333, 3333]);
    expect(allocate(20000, [1, 1, 1])).toEqual([6667, 6667, 6666]);
  });

  it("gives the odd paisa to whoever lost most to rounding", () => {
    // Exact parts are 33.33 and 66.67, so the second person is owed the last paisa.
    expect(allocate(100, [1, 2])).toEqual([33, 67]);
  });

  it("gives the odd paisa to whoever is already owed one", () => {
    expect(allocate(100, [1, 1, 1], [-0.7, 0.3, 0.4])).toEqual([33, 33, 34]);
    expect(allocate(100, [0, 1, 2], [5, 0, 0])).toEqual([0, 33, 67]);
  });

  it("handles a negative round off", () => {
    expect(allocate(-28, [1, 1, 1])).toEqual([-9, -9, -10]);
    expect(sum(allocate(-1, [5, 3, 2]))).toBe(-1);
  });

  it("copes with fewer paise than people", () => {
    expect(allocate(2, [1, 1, 1, 1])).toEqual([1, 1, 0, 0]);
    expect(allocate(0, [3, 1])).toEqual([0, 0]);
  });

  it("never charges someone with no weight", () => {
    expect(allocate(101, [0, 1, 1])).toEqual([0, 51, 50]);
  });

  it("splits evenly when nobody has any weight", () => {
    expect(allocate(101, [0, 0])).toEqual([51, 50]);
  });

  it("stays exact on amounts too big for ordinary number maths", () => {
    const huge = 9_000_000_000_000;
    const parts = allocate(huge, [999_999_999_999, 1, 1_000_000_007]);
    expect(sum(parts)).toBe(huge);
  });

  it("refuses bad input", () => {
    expect(() => allocate(10.5, [1])).toThrow(RangeError);
    expect(() => allocate(10, [])).toThrow(RangeError);
    expect(() => allocate(10, [-1, 2])).toThrow(RangeError);
    expect(() => allocate(10, [0.5, 1])).toThrow(RangeError);
  });
});

describe("splitBill", () => {
  it("gives a solo item to one person and shares the rest", () => {
    const bill = { items: [item("dosa", 12000), item("coffee", 4500, 2)], charges: [] };
    const split = splitBill(bill, ["you", "a"], { dosa: ["a"], coffee: ["you", "a"] }, 0);
    expect(totals(split)).toEqual([4500, 16500]);
    expect(split.shares[1].lines).toEqual([
      { itemId: "dosa", name: "dosa", sharedBy: 1, paise: 12000 },
      { itemId: "coffee", name: "coffee", sharedBy: 2, paise: 4500 },
    ]);
  });

  it("shares an item three ways without losing a paisa", () => {
    const bill = { items: [item("gulab-jamun", 16000)], charges: [] };
    const ids = ["you", "a", "b"];
    expect(totals(splitBill(bill, ids, { "gulab-jamun": ids }, 0))).toEqual([5334, 5333, 5333]);
  });

  it("splits tax and tip by what each person ate, not by head", () => {
    const bill = {
      items: [item("biryani", 30000), item("papad", 10000)],
      charges: [{ label: "GST 5%", paise: 2000 }],
    };
    const split = splitBill(bill, ["you", "a"], { biryani: ["you"], papad: ["a"] }, 4000);
    expect(split.shares.map((share) => share.charges[0].paise)).toEqual([1500, 500]);
    expect(split.shares.map((share) => share.tipPaise)).toEqual([3000, 1000]);
    expect(totals(split)).toEqual([34500, 11500]);
  });

  it("keeps equal shares within a paisa of each other", () => {
    // Found by the browser test: six people sharing everything came out up to 10 paise apart.
    for (const bill of sampleBills) {
      for (let count = 2; count <= 10; count += 1) {
        const ids = Array.from({ length: count }, (_, index) => `p${index}`);
        const all = Object.fromEntries(bill.items.map(({ id }) => [id, ids]));
        const amounts = totals(splitBill(bill, ids, all, 7250));
        expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1);
      }
    }
  });

  it("charges nothing to someone who had nothing", () => {
    const bill = { items: [item("dosa", 12000)], charges: [{ label: "GST", paise: 600 }] };
    const split = splitBill(bill, ["you", "a"], { dosa: ["you"] }, 5000);
    expect(totals(split)).toEqual([17600, 0]);
  });

  it("holds tax and tip back for items nobody has claimed", () => {
    const bill = {
      items: [item("biryani", 30000), item("papad", 10000)],
      charges: [{ label: "GST", paise: 2000 }],
    };
    const split = splitBill(bill, ["you", "a"], { biryani: ["you"] }, 0);
    expect(totals(split)).toEqual([31500, 0]);
    expect(split.unclaimed).toEqual({ itemIds: ["papad"], totalPaise: 10500 });
  });

  it("leaves the whole bill unclaimed at the start", () => {
    const split = splitBill(sampleBills[1], ["you", "a"], {}, 10000);
    expect(totals(split)).toEqual([0, 0]);
    expect(split.unclaimed.totalPaise).toBe(sampleBills[1].totalPaise + 10000);
  });

  it("ignores people who are no longer on the bill", () => {
    const bill = { items: [item("dosa", 12000)], charges: [] };
    expect(totals(splitBill(bill, ["you"], { dosa: ["you", "gone"] }, 0))).toEqual([12000]);
    expect(splitBill(bill, ["you"], { dosa: ["gone"] }, 0).unclaimed.itemIds).toEqual(["dosa"]);
  });

  it("works for a table of one", () => {
    const [bill] = sampleBills;
    const all = Object.fromEntries(bill.items.map(({ id }) => [id, ["you"]]));
    expect(totals(splitBill(bill, ["you"], all, 1))).toEqual([bill.totalPaise + 1]);
  });
});

/** Small seeded generator, so a failure can be repeated exactly. */
function seeded(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
}

function expectExact(bill: Pick<Bill, "items" | "charges">, split: Split, tipPaise: number) {
  // The shares and anything unclaimed make the whole bill, to the paisa.
  expect(sum(totals(split)) + split.unclaimed.totalPaise).toBe(split.totalPaise);

  for (const share of split.shares) {
    // Every person's own slip adds up line by line.
    expect(sum(share.lines.map((line) => line.paise))).toBe(share.foodPaise);
    expect(share.foodPaise + sum(share.charges.map((c) => c.paise)) + share.tipPaise).toBe(
      share.totalPaise,
    );
    expect(share.totalPaise).toBeGreaterThanOrEqual(0);
  }

  if (split.unclaimed.itemIds.length > 0) return;
  expect(split.unclaimed.totalPaise).toBe(0);
  expect(sum(split.shares.map((share) => share.tipPaise))).toBe(tipPaise);
  bill.charges.forEach((charge, row) => {
    expect(sum(split.shares.map((share) => share.charges[row].paise))).toBe(charge.paise);
  });
  for (const billItem of bill.items) {
    const parts = split.shares.flatMap((s) => s.lines.filter((l) => l.itemId === billItem.id));
    expect(sum(parts.map((line) => line.paise))).toBe(lineTotal(billItem));
    const paise = parts.map((line) => line.paise);
    expect(Math.max(...paise) - Math.min(...paise)).toBeLessThanOrEqual(1);
  }
}

describe("every split adds up exactly", () => {
  it.each(sampleBills)("$restaurant, 1,000 random splits", (bill) => {
    const pick = seeded(bill.totalPaise);
    for (let run = 0; run < 1000; run += 1) {
      const ids = Array.from({ length: 1 + pick(10) }, (_, index) => `p${index}`);
      const assignments = Object.fromEntries(
        bill.items.map(({ id }) => [id, ids.filter(() => pick(3) === 0)]),
      );
      const tip = pick(50000);
      expectExact(bill, splitBill(bill, ids, assignments, tip), tip);
    }
  });

  it("holds for 2,000 random bills with awkward prices", () => {
    const pick = seeded(20261228);
    let worst = 0;
    for (let run = 0; run < 2000; run += 1) {
      const bill = {
        items: Array.from({ length: 1 + pick(12) }, (_, i) =>
          item(`i${i}`, 100 + pick(99999), 1 + pick(6)),
        ),
        charges: [
          { label: "Tax", paise: pick(9999) },
          { label: "Round off", paise: pick(100) - 50 },
        ],
      };
      const ids = Array.from({ length: 1 + pick(10) }, (_, index) => `p${index}`);
      const assignments = Object.fromEntries(
        bill.items.map(({ id }) => [id, [ids[pick(ids.length)], ids[pick(ids.length)]]]),
      );
      const tip = pick(20000);
      const split = splitBill(bill, ids, assignments, tip);
      expectExact(bill, split, tip);

      // Nobody ends up more than two paise from their exact share, however many items they shared.
      const food = sum(bill.items.map(lineTotal));
      for (const share of split.shares) {
        const exactFood = sum(
          bill.items
            .filter(({ id }) => assignments[id].includes(share.personId))
            .map((entry) => lineTotal(entry) / new Set(assignments[entry.id]).size),
        );
        const exact = (exactFood * split.totalPaise) / food;
        worst = Math.max(worst, Math.abs(share.totalPaise - exact));
      }
    }
    expect(worst).toBeLessThan(2);
  });
});
