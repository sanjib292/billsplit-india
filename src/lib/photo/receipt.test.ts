import { describe, expect, it } from "vitest";
import {
  addsUp,
  foodLegibility,
  isUpright,
  legibility,
  mergeLooks,
  printArea,
  readNumber,
  readReceipt,
  type Word,
} from "./receipt";

/**
 * Rows as the reader would return them. A trailing "~" marks a word it was unsure of, and a trailing
 * "^" one whose first character it was a little less sure of than the rest. A leading "_" marks one
 * whose first character is twice as wide as it should be.
 */
function rows(text: string): Word[][] {
  return text
    .trim()
    .split("\n")
    .map((line, row) =>
      line
        .trim()
        .split(/\s+/)
        .map((raw, index) => ({
          text: raw.replace(/^_|[~^]$/g, ""),
          confidence: raw.endsWith("~") ? 40 : raw.endsWith("^") ? 70 : 95,
          weakStart: raw.endsWith("^") ? 4 : 0,
          wideStart: raw.startsWith("_"),
          box: { x0: index * 90, y0: row * 40, x1: index * 90 + 80, y1: row * 40 + 30 },
        })),
    );
}

const read = (text: string) => readReceipt(rows(text));
const short = (text: string) =>
  read(text).items.map((item) => [item.name, item.qty, item.paise / 100]);

describe("numbers", () => {
  it.each([
    ["1,050.00", 105000],
    ["1,25,000.50", 12500050],
    ["380", 38000],
    ["₹380/-", 38000],
    ["-0.16", -16],
    ["(158.00)", -15800],
    ["230,00", 23000],
    ["1.050,00", 105000],
    ["32O.0O", 32000],
    ["9s", 9500],
    ["50.75|", 5075],
  ])("reads %s", (text, paise) => expect(readNumber(text)?.paise).toBe(paise));

  it.each(["Roti", "Soda", "(2", "21/12/26", "20:41", "KOT88B", "2.5%", "-", ""])(
    "does not take %j for an amount",
    (text) => expect(readNumber(text)).toBeNull(),
  );
});

describe("layouts", () => {
  it("reads item, quantity, rate, amount", () => {
    expect(
      read(`
        REHEARSAL RASOI
        Date: 21/12/26 20:41
        Item Qty Rate Amt
        Butter Naan 6 55.00 330.00
        Dal Makhani 1 290.00 290.00
        CGST @2.5% 15.50
        SGST @2.5% 15.50
        GRAND TOTAL 651.00
        Thank you`),
    ).toMatchObject({
      restaurant: "REHEARSAL RASOI",
      printed: "21/12/26, 20:41",
      items: [
        { name: "Butter Naan", qty: 6, paise: 33000, doubt: null },
        { name: "Dal Makhani", qty: 1, paise: 29000, doubt: null },
      ],
      charges: [
        { label: "CGST 2.5%", paise: 1550 },
        { label: "SGST 2.5%", paise: 1550 },
      ],
      totalPaise: 65100,
    });
  });

  it("tells serial numbers from quantities", () => {
    expect(short("Sr Item Qty Rate Amt\n1 Roti 4 20.00 80.00\n2 Dal 1 90.00 90.00\nTotal 170.00")).toEqual([
      ["Roti", 4, 80],
      ["Dal", 1, 90],
    ]);
    expect(short("1 Roti 80.00\n2 Dal 90.00\n3 Rice 60.00\nTotal 230.00")).toEqual([
      ["Roti", 1, 80],
      ["Dal", 1, 90],
      ["Rice", 1, 60],
    ]);
    expect(short("Qty Item Amount\n4 Roti 80.00\n1 Dal 90.00\nTotal 170.00")).toEqual([
      ["Roti", 4, 80],
      ["Dal", 1, 90],
    ]);
  });

  it("reads 2 x in front of, behind and under a name", () => {
    expect(short("2 x Masala Dosa 240.00\n1 x Idli 60.00\nTotal 300.00")).toEqual([
      ["Masala Dosa", 2, 240],
      ["Idli", 1, 60],
    ]);
    expect(short("Masala Dosa x2 240.00\nIdli x1 60.00\nTotal 300.00")).toEqual([
      ["Masala Dosa", 2, 240],
      ["Idli", 1, 60],
    ]);
    expect(short("Item Qty Rate Amount\nMasala Dosa\n2 x 120.00 240.00\nIdli\n1 x 60.00 60.00\nTotal 300.00")).toEqual([
      ["Masala Dosa", 2, 240],
      ["Idli", 1, 60],
    ]);
  });

  it("keeps numbers that are part of a name", () => {
    expect(
      short(`Item Qty Rate Amount
        Chicken 65 1 240.00 240.00
        7 Up 2 40.00 80.00
        Water 500 ml 1 20.00 20.00
        Gulab Jamun (2 pcs) 3 90.00 270.00
        Total 610.00`),
    ).toEqual([
      ["Chicken 65", 1, 240],
      ["7 Up", 2, 80],
      ["Water 500 ml", 1, 20],
      ["Gulab Jamun (2 pcs)", 3, 270],
    ]);
  });

  it("joins a long name and skips menu sections", () => {
    expect(
      short(`Item Qty Rate Amount
        STARTERS
        Paneer Bhurji 1 260.00 260.00
        with Butter Pav
        BREADS
        Butter Naan 2 50.00 100.00
        Total 360.00`),
    ).toEqual([
      ["Paneer Bhurji with Butter Pav", 1, 260],
      ["Butter Naan", 2, 100],
    ]);
  });
});

describe("totals and charges", () => {
  const food = "Item Qty Rate Amount\nThali 2 200.00 400.00\n";

  it("uses the final total, not the ones before it or the cash after it", () => {
    const bill = read(`${food}Total 400.00\nCGST 2.5% 10.00\nSGST 2.5% 10.00\nRound Off -0.40\nNet Payable 419.60\nCash 500.00\nChange 80.40`);
    expect(bill.totalPaise).toBe(41960);
    expect(bill.items).toHaveLength(1);
    expect(bill.charges.map((charge) => charge.paise)).toEqual([1000, 1000, -40]);
  });

  it("takes a discount off even when the minus sign is not printed", () => {
    const bill = read(`${food}Discount 10% 40.00\nGST 5% 18.00\nBill Amount 378.00`);
    expect(bill.charges).toEqual([
      { label: "Discount 10%", paise: -4000 },
      { label: "GST 5%", paise: 1800 },
    ]);
    expect(bill.totalPaise).toBe(37800);
  });

  it("does not add tax twice when prices already include it", () => {
    const bill = read(`${food}CGST 9.52\nSGST 9.52\nGrand Total 400.00`);
    expect(bill.charges).toEqual([]);
    expect(bill.totalPaise).toBe(40000);
  });

  it("does not take the restaurant's tax number for a charge", () => {
    expect(read(`${food}GSTIN 29\nTotal 400.00`).charges).toEqual([]);
  });

  it("says when there is no total to read", () => {
    expect(read(food)).toMatchObject({ totalPaise: null, items: [{ name: "Thali" }] });
  });
});

describe("checking its own work", () => {
  it("repairs a misread amount when the rest of the bill proves it", () => {
    const bill = read(`Item Qty Rate Amount
      Chilli Paneer 1 310.00 310.99~
      Tandoori Roti 8 30.00 240.00
      Total 550.00`);
    expect(bill.items.map((item) => item.paise)).toEqual([31000, 24000]);
    expect(bill.items[0].doubt).toMatch(/worked out/);
    expect(bill.items[1].doubt).toBeNull();
  });

  it("gets CGST back from SGST, but only when that makes the bill add up", () => {
    const bill = "Item Qty Rate Amount\nThali 2 200.00 400.00\nCGST 2.5% Sl.2D~\nSGST 2.5% 10.00\n";
    expect(read(`${bill}Net Payable 420.00`).charges).toEqual([
      { label: "CGST 2.5%", paise: 1000 },
      { label: "SGST 2.5%", paise: 1000 },
    ]);
    expect(read(`${bill}Net Payable 435.00`).charges).toHaveLength(1);
  });

  it("does not take a charge with no amount for the end of a dish name", () => {
    const bill = read("Item Qty Rate Amount\nThali 2 200.00 400.00\nCGST xx~\nTotal 420.00");
    expect(bill.items.map((item) => item.name)).toEqual(["Thali"]);
  });

  it("keeps the quantity when the rate is unreadable, and leaves smudges out of names", () => {
    expect(
      short("Item Qty Rate Amount\nLime Soda 3 00.00 270.00\nMc~ es~ cs~ Cf~\nTotal 270.00"),
    ).toEqual([["Lime Soda", 3, 270]]);
  });

  it("pulls apart a quantity that ran into the rate", () => {
    expect(short("Item Qty Rate Amount\nJowar Bhakri 335.00 105.00\nTotal 105.00")).toEqual([
      ["Jowar Bhakri", 3, 105],
    ]);
  });

  it("does not take a misread times sign or a smudge for a dish", () => {
    const thali = [["Thali", 2, 400]];
    expect(short("Thali\n2 xX 200.00 400.00\nTotal 400.00")).toEqual(thali);
    expect(short("Thali\nMc~ es~ cs~\n2 x 200.00 400.00\nTotal 400.00")).toEqual(thali);
  });

  it("knows print from gibberish", () => {
    expect(legibility(rows("Butter Naan 6 55.00 330.00"))).toBe(1);
    expect(legibility(rows("Vos~ 1~ nw~ Me~ TT~ Sr"))).toBeLessThan(0.3);
    expect(legibility([])).toBe(0);
  });

  it("gets a lost quantity back from rate and amount", () => {
    expect(short("Item Qty Rate Amount\nTandoori Chicken iN~ 190 380\nTotal 380")).toEqual([
      ["Tandoori Chicken", 2, 380],
    ]);
  });

  it("points at the line that does not work when nothing proves it", () => {
    const bill = read("Item Qty Rate Amount\nRoti 8 30.00 210.00\nDal 1 90.00 90.00\nTotal 999.00");
    expect(bill.items[0]).toMatchObject({ paise: 21000, doubt: expect.stringMatching(/rate/) });
    expect(bill.items[1].doubt).toBeNull();
    expect(bill.totalPaise).toBe(99900);
  });

  it("fixes a menu word it was unsure of and leaves a clear or unknown word alone", () => {
    expect(
      short("Item Qty Rate Amount\nTandoori Rotj~ 1 30.00 30.00\nZorba~ Rotj 1 90.00 90.00\nTotal 120.00"),
    ).toEqual([
      ["Tandoori Roti", 1, 30],
      ["Zorba Rotj", 1, 90],
    ]);
  });
});

it("is not confused by a tax invoice heading", () => {
  expect(short("TAX INVOICE\nThali 2 200.00 400.00\nTotal 400.00")).toEqual([["Thali", 2, 400]]);
});

it("comes back empty, not broken, for a photo with no bill in it", () => {
  const nothing = { items: [], charges: [], totalPaise: null };
  expect(readReceipt([])).toMatchObject(nothing);
  expect(read("~~ | .\nHELLO WORLD\nxx")).toMatchObject(nothing);
});

describe("the rupee sign, which the reader has never learned", () => {
  const items = (text: string) =>
    read(text).items.map((item) => [item.name, item.qty, item.paise / 100, item.doubt]);

  it("is not taken for the first digit of an amount", () => {
    const bill = read(`
      Mockup Mess
      12 Made Up Lane, Chennai,
      Tamil Nadu 793531
      Date: Time: 15:46 Table: 13
      21/12/2026
      CUSTOMER - A Guest
      2 X Masala Dosa 3538.00^
      1 x Paneer Butter 3295.00^
      Masala
      2 xX~ Hakka Noodles 3878.00^
      1 x Butter Naan $399.00~
      SUBTOTAL: 32,110.00^
      CGST (9%): 3189.90^
      SGST (9%): 3189.90^
      TOTAL: _2,489.80~`);
    expect(bill).toMatchObject({
      restaurant: "Mockup Mess",
      printed: "21/12/2026, 15:46",
      items: [
        { name: "Masala Dosa", qty: 2, paise: 53800, doubt: null },
        { name: "Paneer Butter Masala", qty: 1, paise: 29500, doubt: null },
        { name: "Hakka Noodles", qty: 2, paise: 87800, doubt: null },
        { name: "Butter Naan", qty: 1, paise: 39900, doubt: null },
      ],
      charges: [{ paise: 18990 }, { paise: 18990 }],
      totalPaise: 248980,
    });
  });

  it("is dropped from the rate as well as the amount", () => {
    expect(
      items("Item Qty Rate Amount\nRoti 3 370.00^ 3210.00^\nDal 1 $260.00~ 3260.00^\nTotal 3470.00^"),
    ).toEqual([
      ["Roti", 3, 210, null],
      ["Dal", 1, 260, null],
    ]);
  });

  it("is dropped when it stands apart, and when Rs. or INR is printed instead", () => {
    expect(items("2 x Roti 3~ 80.00\n1 x Dal ¥~ 260.00\nTotal 3~ 340.00")).toEqual([
      ["Roti", 2, 80, null],
      ["Dal", 1, 260, null],
    ]);
    for (const sign of ["Rs.", "Rs", "INR"])
      expect(items(`2 x Roti ${sign} 80.00\n1 x Dal ${sign} 260.00\nTotal ${sign} 340.00`)).toEqual([
        ["Roti", 2, 80, null],
        ["Dal", 1, 260, null],
      ]);
  });

  it("works on whole rupees with a slash and dash", () => {
    expect(items("Roti 380/-^\nDal 3260/-^\nTotal %340/-~")).toEqual([
      ["Roti", 1, 80, null],
      ["Dal", 1, 260, null],
    ]);
  });

  it("lets the total settle a line that could go either way, and marks it for a look", () => {
    const worked = "One digit was unclear, so this was worked out from the rest of the bill.";
    // The sign on the last dish was lost, so its 3 is real.
    expect(items("Kulfi 3180.00^\nDal 3260.00^\nLime Soda 360.00^\nTotal 3800.00^")).toEqual([
      ["Kulfi", 1, 180, null],
      ["Dal", 1, 260, null],
      ["Lime Soda", 1, 360, worked],
    ]);
    // Here 380 + 60 and 80 + 360 both fit the total, so the payer has to look at both.
    const both = items("Roti 380.00^\nDal 3260.00^\nLime Soda 360.00^\nTotal 3700.00^");
    expect(both.map((item) => item[3])).toEqual([worked, null, worked]);
  });

  it("is not imagined on a bill whose prices really start with 3", () => {
    expect(items("Thali 350.00\nBiryani 380.00\nPaneer 320.00\nTotal 1,050.00")).toEqual([
      ["Thali", 1, 350, null],
      ["Biryani", 1, 380, null],
      ["Paneer", 1, 320, null],
    ]);
    expect(items("Party Thali 3250.00\nTotal 3250.00")).toEqual([["Party Thali", 1, 3250, null]]);
    // One faint digit is not enough to doubt the rest.
    expect(items("Thali 350.00^\nDal 120.00\nRoti 40.00\nTotal 510.00")).toEqual([
      ["Thali", 1, 350, null],
      ["Dal", 1, 120, null],
      ["Roti", 1, 40, null],
    ]);
  });

  it("is any digit or mark, and a swallowed one leaves a wide first digit", () => {
    expect(
      items("Murgh Malai 2760.00^\nDal ®345.00~\nPulao _230.00^\nRoti 8175.00^\nTotal ?1,510.00~"),
    ).toEqual([
      ["Murgh Malai", 1, 760, null],
      ["Dal", 1, 345, null],
      ["Pulao", 1, 230, null],
      ["Roti", 1, 175, null],
    ]);
  });

  it("can sit so close to the quantity that the two are read as one", () => {
    expect(items("Item Qty Rate Amount\nRajma 1%190.00 190.00\nRoti 2 ¥20.00~ ¥40.00~\nTotal 230.00")).toEqual([
      ["Rajma", 1, 190, null],
      ["Roti", 2, 40, null],
    ]);
  });

  it("leaves a dish out, not on the end of another, when its amount is spoilt", () => {
    expect(items("Pakora ¥270/-~\nKesar Lassi Tie60/-~\nTotal ¥430/-~").map((item) => item[0])).toEqual(["Pakora"]);
  });

  it("does not make a clear bill look like gibberish", () => {
    expect(legibility(rows("2 x Masala Dosa 3538.00~\n1 x Idli ¥60.00~"))).toBe(1);
  });
});

describe("photos of real bills", () => {
  const smudged = `
    Bl~ ur~ red~ na~ me~
    ad~ dr~ ess~ li~ ne~
    1 REAL CHEESE BREAD 13,500
    1 SAUSAGE BREAD 15,000
    TOTAL 28,500`;

  it("judges a bill by its food, not by a smudged address", () => {
    expect(legibility(rows(smudged))).toBeLessThan(0.75);
    expect(foodLegibility(rows(smudged), read(smudged))).toBe(1);
    expect(addsUp(read(smudged))).toBe(true);
  });

  it("does not take a crease for a price", () => {
    const words = rows(`
      1 Masala Dosa 120.00
      |~ ae~ =~ 4~
      1 Filter Coffee 40.00
      Total 160.00`);
    expect(readReceipt(words).items.map((item) => item.name)).toEqual(["Masala Dosa", "Filter Coffee"]);
  });

  it("stops the food at a shortened subtotal and knows a shortened service charge", () => {
    const bill = read(`
      1 Truffle Cream 760
      1 Carbonara 700
      SUBTTL 1,460
      SVC CHG 6% 87.60
      TOTAL 1,547.60`);
    expect(bill.items).toHaveLength(2);
    expect(bill.charges).toEqual([{ label: "SVC CHG 6%", paise: 8760 }]);
    expect(addsUp(bill)).toBe(true);
  });

  it("does not cut the first digit off blurred prices because one of them starts oddly", () => {
    const bill = read(`
      1 Potato Bread 19,000^
      1 Green Tea Spread h2,000^
      1 White Choco Spread 52,000^
      TOTAL 123,100
      CARD 123,100`);
    expect(bill.items[0].paise).toBe(19_000_00);
    expect(bill.items.at(-1)?.paise).toBe(52_000_00);
  });
});

describe("looking twice", () => {
  const texts = (merged: Word[][]) => merged.map((row) => row.map((word) => word.text).join(" "));

  it("takes a skipped line from the other look, in its place on the page", () => {
    const [name, dosa, coffee] = rows(`
      Udupi Cafe
      Dosa 120.00
      Coffee 40.00`);
    expect(texts(mergeLooks([name, coffee], [dosa, coffee]))).toEqual(["Udupi Cafe", "Dosa 120.00", "Coffee 40.00"]);
  });

  it("keeps the surer reading of a line both looks saw", () => {
    expect(texts(mergeLooks(rows("Dosa 720.00~"), rows("Dosa 120.00")))).toEqual(["Dosa 120.00"]);
    expect(texts(mergeLooks(rows("Dosa 120.00"), rows("Dosa 720.00~")))).toEqual(["Dosa 120.00"]);
  });

  it("does not add a line of smudges", () => {
    expect(texts(mergeLooks(rows("Dosa 120.00"), rows("Dosa 120.00\nae~ ||~ =~")))).toEqual(["Dosa 120.00"]);
  });

  it("keeps faint prices inside the closer look", () => {
    const words = rows(`
      Masala Dosa Special 120.00~
      Filter Coffee Large 40.00~`);
    expect(printArea(words, { width: 1000, height: 400 }).x1).toBeGreaterThan(350);
  });

  it("looks at the whole picture when it is sure of almost nothing", () => {
    expect(printArea(rows("ae~ ||~"), { width: 1000, height: 400 })).toEqual({ x0: 0, y0: 0, x1: 1000, y1: 400 });
  });

  it("can tell an upright bill from one on its side", () => {
    expect(isUpright(rows("Masala Dosa\nFilter Coffee"))).toBe(true);
    expect(isUpright(rows("ae~ ||~ =~\nmn~ oo~"))).toBe(false);
  });
});
