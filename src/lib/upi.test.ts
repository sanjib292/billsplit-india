import jsQR from "jsqr";
import { encode } from "uqr";
import { describe, expect, it } from "vitest";
import { sampleBills } from "./bills";
import { DEMO_PAYEE_NAME, DEMO_UPI_ID, paymentNote, upiIdProblem, upiLink } from "./upi";

const payment = {
  upiId: DEMO_UPI_ID,
  payeeName: DEMO_PAYEE_NAME,
  paise: 48250,
  note: "Chaar Chammach Dhaba",
};

describe("upiLink", () => {
  it("carries the payee, exact amount, currency and note", () => {
    expect(upiLink(payment)).toBe(
      "upi://pay?pa=billsplit.demo@example&pn=Demo%20payer&am=482.50&cu=INR&tn=Chaar%20Chammach%20Dhaba",
    );
  });

  it.each([
    [5, "0.05"],
    [100, "1.00"],
    [33334, "333.34"],
    [12345678, "123456.78"],
  ])("writes %i paise as am=%s", (paise, amount) => {
    expect(new URL(upiLink({ ...payment, paise })).searchParams.get("am")).toBe(amount);
  });

  it("escapes names so they cannot add their own fields", () => {
    const link = new URL(upiLink({ ...payment, payeeName: "A&am=1 #x" }));
    expect(link.searchParams.get("pn")).toBe("A&am=1 #x");
    expect(link.searchParams.getAll("am")).toEqual(["482.50"]);
  });

  it("uses the UPI ID when there is no name", () => {
    expect(new URL(upiLink({ ...payment, payeeName: " " })).searchParams.get("pn")).toBe(
      DEMO_UPI_ID,
    );
  });

  it("refuses an amount or ID that cannot be paid", () => {
    expect(() => upiLink({ ...payment, paise: 0 })).toThrow(RangeError);
    expect(() => upiLink({ ...payment, paise: -5 })).toThrow(RangeError);
    expect(() => upiLink({ ...payment, paise: 1.5 })).toThrow(RangeError);
    expect(() => upiLink({ ...payment, upiId: "nobody" })).toThrow(RangeError);
  });
});

describe("upiIdProblem", () => {
  it.each([DEMO_UPI_ID, "name@bank", "a.b-c_1@okbank2", "  name@bank  "])("accepts %j", (id) => {
    expect(upiIdProblem(id)).toBeNull();
  });

  it("explains each kind of mistake", () => {
    expect(upiIdProblem("")).toMatch(/Add the UPI ID/);
    expect(upiIdProblem("someone@mail.example")).toMatch(/email address/);
    for (const id of ["name", "name@", "@bank", "my name@bank", "name@bank&am=1", "a@b@c"]) {
      expect(upiIdProblem(id)).toMatch(/Check the UPI ID/);
    }
  });

  it("ships a demo ID whose handle is the reserved word example", () => {
    expect(DEMO_UPI_ID.split("@")[1]).toBe("example");
  });
});

it("keeps the payment note plain", () => {
  expect(paymentNote("Filter & Ghee Tiffin Room")).toBe("Filter and Ghee Tiffin Room");
  expect(paymentNote("Café #1 (नई)")).toBe("Caf 1");
});

describe("the QR code", () => {
  /** Draws the code as pixels, the way a camera would see it, and reads it back. */
  function scan(text: string): string | undefined {
    const { data, size } = encode(text, { ecc: "M", border: 4 });
    const scale = 4;
    const width = size * scale;
    const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
    for (let y = 0; y < width; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (data[Math.floor(y / scale)][Math.floor(x / scale)]) {
          pixels.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 3);
        }
      }
    }
    return jsQR(pixels, width, width)?.data;
  }

  it.each(sampleBills)("scans back to the exact link for $restaurant", (bill) => {
    const link = upiLink({
      ...payment,
      paise: bill.totalPaise - 1,
      note: paymentNote(bill.restaurant),
    });
    expect(scan(link)).toBe(link);
  });
});
