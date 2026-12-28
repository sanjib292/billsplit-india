import { describe, expect, it } from "vitest";
import { formatPaise } from "./money";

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
