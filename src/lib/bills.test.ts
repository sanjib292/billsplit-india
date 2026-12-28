import { describe, expect, it } from "vitest";
import { findBill, lineTotal, sampleBills } from "./bills";

it("ships three sample bills with different ids", () => {
  expect(sampleBills).toHaveLength(3);
  expect(new Set(sampleBills.map((bill) => bill.id)).size).toBe(3);
  expect(findBill("dhaba")?.restaurant).toBe("Chaar Chammach Dhaba");
  expect(findBill("nope")).toBeUndefined();
});

describe.each(sampleBills)("$restaurant", (bill) => {
  const food = bill.items.reduce((total, item) => total + lineTotal(item), 0);
  const charge = (label: string) => bill.charges.find((line) => line.label === label)?.paise ?? 0;

  it("adds up to the printed total", () => {
    const charges = bill.charges.reduce((total, line) => total + line.paise, 0);
    expect(food + charges).toBe(bill.totalPaise);
  });

  it("charges 5% GST on food and service, then rounds to a whole rupee", () => {
    const service = charge("Service charge 10%");
    const half = Math.round((food + service) * 0.025);
    expect(charge("CGST 2.5%")).toBe(half);
    expect(charge("SGST 2.5%")).toBe(half);
    expect(bill.totalPaise % 100).toBe(0);
    expect(Math.abs(charge("Round off"))).toBeLessThanOrEqual(50);
  });

  it("has unique items and as many people as the occasion says", () => {
    expect(new Set(bill.items.map((item) => item.id)).size).toBe(bill.items.length);
    expect(bill.occasion).toContain(String(bill.friends.length + 1));
  });
});
