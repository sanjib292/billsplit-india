/**
 * "example" is not a UPI handle we know of, so this ID should not reach anyone's account.
 * Do not swap in a handle like @upi or a bank's: someone real could own that ID.
 */
export const DEMO_UPI_ID = "billsplit.demo@example";
export const DEMO_PAYEE_NAME = "Demo payer";

const UPI_ID = /^[a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9]{1,63}$/i;
const EMAIL = /^\S+@\S+\.\S+$/;

/** Says what is wrong with a UPI ID in words the payer can act on, or null if it looks right. */
export function upiIdProblem(value: string): string | null {
  const id = value.trim();
  if (id === "") return "Add the UPI ID your friends should pay.";
  if (EMAIL.test(id)) return "That looks like an email address. A UPI ID looks like name@bank.";
  if (!UPI_ID.test(id)) return "Check the UPI ID. It should look like name@bank, with no spaces.";
  return null;
}

/** Payment apps are picky about symbols in the note, so keep letters, digits and spaces. */
export function paymentNote(restaurant: string): string {
  return restaurant
    .replace(/&/g, "and")
    .replace(/[^a-z0-9 ]/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 50);
}

export function upiLink(payment: {
  upiId: string;
  payeeName: string;
  paise: number;
  note: string;
}): string {
  const upiId = payment.upiId.trim();
  if (upiIdProblem(upiId)) throw new RangeError("Not a valid UPI ID");
  if (!Number.isSafeInteger(payment.paise) || payment.paise <= 0) {
    throw new RangeError(
      `A UPI payment needs a positive whole number of paise, got ${payment.paise}`,
    );
  }
  const amount = `${Math.floor(payment.paise / 100)}.${String(payment.paise % 100).padStart(2, "0")}`;
  const fields = [
    // The @ stays readable because some apps do not decode %40.
    `pa=${upiId}`,
    `pn=${encodeURIComponent(payment.payeeName.trim() || upiId)}`,
    `am=${amount}`,
    "cu=INR",
    `tn=${encodeURIComponent(payment.note)}`,
  ];
  return `upi://pay?${fields.join("&")}`;
}
