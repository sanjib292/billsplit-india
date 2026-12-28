const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

/** All amounts in the app are whole paise, so shares can never drift by a rounding error. */
export function formatPaise(paise: number): string {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected whole paise, got ${paise}`);
  }
  return rupees.format(paise / 100);
}
