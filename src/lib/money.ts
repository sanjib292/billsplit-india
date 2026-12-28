const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const plain = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function assertPaise(paise: number): void {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected whole paise, got ${paise}`);
  }
}

/** All amounts in the app are whole paise, so shares can never drift by a rounding error. */
export function formatPaise(paise: number): string {
  assertPaise(paise);
  return rupees.format(paise / 100);
}

/** The way a till prints it: no rupee sign, always two decimals. */
export function formatPrinted(paise: number): string {
  assertPaise(paise);
  return plain.format(paise / 100);
}

/** Reads what someone typed, like "50", "72.5" or "1,200". Returns null if it is not an amount. */
export function parseRupees(text: string): number | null {
  const cleaned = text.replace(/[₹,\s]/g, "");
  if (cleaned === "") return 0;
  const match = /^(\d{1,7})(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}
