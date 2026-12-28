import { describe, expect, it } from "vitest";
import { formatPaise, formatPrinted, parseRupees } from "./money";

describe("formatPaise", () => {
  it("shows rupees with two decimals", () => {
    expect(formatPaise(5)).toBe("₹0.05");
    expect(formatPaise(48250)).toBe("₹482.50");
  });

  it("groups digits the Indian way", () => {
    expect(formatPaise(12345678)).toBe("₹1,23,456.78");
  });

  it("refuses fractions of a paisa", () => {
    expect(() => formatPaise(10.5)).toThrow(RangeError);
    expect(() => formatPaise(Number.NaN)).toThrow(RangeError);
  });
});

it("prints till amounts without a rupee sign", () => {
  expect(formatPrinted(33000)).toBe("330.00");
  expect(formatPrinted(-28)).toBe("-0.28");
});

describe("parseRupees", () => {
  it.each([
    ["50", 5000],
    ["72.5", 7250],
    ["72.05", 7205],
    ["₹1,200", 120000],
    [" 0 ", 0],
    ["", 0],
    ["19.", 1900],
  ])("reads %j as %i paise", (text, paise) => {
    expect(parseRupees(text)).toBe(paise);
  });

  it.each(["abc", "-50", "1.234", "1e3", "12.5.1", "10%"])("refuses %j", (text) => {
    expect(parseRupees(text)).toBeNull();
  });
});
