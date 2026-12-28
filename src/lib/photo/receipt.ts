import type { Charge } from "../bills";
import { snapToMenu } from "./menu-words";
import type { Box } from "./prepare";

/** One word the reader saw. Confidence runs from 0 to 100. */
export type Word = {
  text: string;
  confidence: number;
  box: Box;
  /** How much less sure the reader was of the first character than of the rest. */
  weakStart?: number;
  /** The first character takes up the room of two, so something in front of it was not read. */
  wideStart?: boolean;
};

export type ReadItem = {
  name: string;
  qty: number;
  paise: number;
  box: Box | null;
  /** Set when a person should look at this line, with the reason in plain words. */
  doubt: string | null;
};

export type ReadBill = {
  restaurant: string;
  printed: string;
  items: ReadItem[];
  charges: Charge[];
  /** The total printed on the bill, or null if it could not be found. */
  totalPaise: number | null;
};

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** True when every line that was read makes the total that was printed. */
export const addsUp = ({ items, charges, totalPaise }: ReadBill) =>
  items.length > 0 &&
  sum(items.map((item) => item.paise)) + sum(charges.map((charge) => charge.paise)) === totalPaise;

const TOTAL = /\b(grand|net|payable|to ?pay|bill (amount|amt|total|value)|total (amount|amt|due))\b/i;
const PLAIN_TOTAL = /^\W*total\b/i;
const SUBTOTAL = /\b(sub ?-?t(ot(al)?|tl)|food total|item total|items? total|gross|taxable|total (qty|items|quantity))\b|^\W*items? ?:/i;
const CHARGE =
  /\b([csi]?gst|utgst|vat|cess|tax(es)?|service (charge|chg|chrg|tax)|(serv?|svc)\.? ?(charge|chg|chrg)|s\.? ?charge|packing|packaging|parcel charges?|delivery|round(ing|ed)?( ?-? ?off)?|r\/off|discount|disc|surcharge|container charges?|tips?)\b/i;
const TAX_NUMBER = /\b(gstin|gst ?(no|in|reg)|fssai|tin|pan|cin|hsn|sac)\b/i;
const LESS = /\b(discount|disc|less)\b/i;
const HEADINGS = /\b(items?|qty|quantity|rate|price|amt|amount|particulars?|description|value|sr|s\.? ?no|sl)\b/gi;

/** Characters a till font makes easy to mix up, fixed only inside something that is mostly digits. */
const LOOKALIKES: Record<string, string> = { O: "0", o: "0", D: "0", Q: "0", l: "1", I: "1", i: "1", "|": "1", "!": "1", S: "5", s: "5", B: "8", Z: "2", z: "2" };

type Token = { text: string; confidence: number; box: Box; paise: number | null; whole: number | null; fixed: boolean };

/** Reads "1,050.00", "380", "-0.16", "(158)" or "230,00". Null if it is not a number. */
export function readNumber(raw: string): { paise: number; decimals: boolean; fixed: boolean } | null {
  let text = raw.replace(/^[₹$¥€£%]|^(rs|inr)\.?/i, "").replace(/[)\]}|'"`_:;*]+$/, (end) => (end[0] === ")" && raw.includes("(") ? ")" : ""));
  if (text.startsWith("(") && !text.endsWith(")")) return null; // The start of "(2 pcs)".
  const negative = /^[-~\u2013\u2014\u2212]/.test(text) || /^\(.*\)$/.test(text);
  text = text.replace(/^[-~\u2013\u2014\u2212(]+|\)$/g, "").replace(/\/-?$/, "").replace(/[.,]$/, "");
  const digits = text.replace(/\D/g, "").length;
  if (digits === 0 || digits * 2 < text.length) return null;
  const swapped = text.replace(/[OoDQlIi|!SsBZz]/g, (char) => LOOKALIKES[char]);
  // Thousands always end in a group of three, so one or two digits at the end are paise even when
  // the full stop was read as a comma.
  const match = /^(\d{1,3}(?:[,.]\d{2,3})*[,.]\d{3}|\d{1,7})(?:[.,](\d{1,2}))?$/.exec(swapped);
  if (!match) return null;
  const rupees = Number(match[1].replace(/[,.]/g, ""));
  const cents = Number((match[2] ?? "").padEnd(2, "0"));
  if (rupees > 9_999_999) return null;
  const paise = rupees * 100 + cents;
  return { paise: negative ? -paise : paise, decimals: match[2] !== undefined, fixed: swapped !== text };
}

/** Splits a quantity from the amount after it, when "1 ₹190.00" was read as "1%190.00". */
function unstick(word: Word): Word[] {
  const parts = /^(\d{1,2})[₹$¥€£%](\d[\d,]*(?:[.,]\d{2}|\/-?)?)$/.exec(word.text);
  if (!parts) return [word];
  const { x0, x1 } = word.box;
  const cut = x0 + ((x1 - x0) * parts[1].length) / word.text.length;
  return [
    { ...word, text: parts[1], box: { ...word.box, x1: cut } },
    { ...word, text: parts[2], box: { ...word.box, x0: cut } },
  ];
}

/** A currency sign printed apart from its amount, as in "Rs. 480.00". */
const LONE_SIGN = /^([₹$¥€£%]|rs[.,]?|inr)$/i;

function toTokens(row: readonly Word[]): Token[] {
  const joined: Word[] = [];
  for (const [index, word] of row.entries()) {
    if (LONE_SIGN.test(word.text) && readNumber(row[index + 1]?.text ?? "")) continue;
    const last = joined.at(-1);
    // "460. 09" and "1, 050.00" are one number that the reader split at the full stop or comma.
    if (last && /\d[.,]$/.test(last.text) && /^\d{2,3}([.,]\d+)?$/.test(word.text)) {
      joined[joined.length - 1] = {
        text: last.text + word.text,
        confidence: Math.min(last.confidence, word.confidence),
        box: around([last.box, word.box])!,
      };
    } else joined.push(word);
  }
  return joined.map((word) => {
    const number = readNumber(word.text);
    return {
      ...word,
      paise: number?.paise ?? null,
      whole: number && !number.decimals && number.paise > 0 && number.paise <= 99_00 ? number.paise / 100 : null,
      fixed: number?.fixed ?? false,
    };
  });
}

function around(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) return null;
  return {
    x0: Math.min(...boxes.map((box) => box.x0)),
    y0: Math.min(...boxes.map((box) => box.y0)),
    x1: Math.max(...boxes.map((box) => box.x1)),
    y1: Math.max(...boxes.map((box) => box.y1)),
  };
}

const AMOUNT = /^\D?\d{1,3}(,?\d{2,3})*([.,]\d{2})?(\/-?)?$/;

/**
 * The part of the characters the reader was sure of, from 0 to 1. Gibberish scores low. Amounts are
 * left out, because a rupee sign makes the reader unsure of a clear one.
 */
export function legibility(rows: readonly (readonly Word[])[]): number {
  const words = rows.flat().filter((word) => !AMOUNT.test(word.text));
  const count = (list: readonly Word[]) => sum(list.map((word) => word.text.length));
  return words.length === 0 ? 0 : count(words.filter((word) => word.confidence >= 70)) / count(words);
}

/**
 * The same for the lines the food came from. A logo, a stamp or a smudged address is no reason to
 * refuse a bill whose dishes are clear.
 */
export function foodLegibility(rows: Rows, { items }: ReadBill): number {
  return legibility(
    rows.filter((row) =>
      row.some(({ box }) => {
        const middle = (box.y0 + box.y1) / 2;
        return items.some((item) => item.box && middle > item.box.y0 && middle < item.box.y1);
      }),
    ),
  );
}

const isSure = ({ text, confidence }: Word) =>
  confidence > 80 && text.replace(/[^\p{L}\d]/gu, "").length >= 3;

/** A photo that is upside down or on its side gives almost no words the reader is sure of. */
export const isUpright = (rows: Rows) =>
  rows.flat().filter((word) => isSure(word) && letters(word.text) >= 3).length >= 4;

/**
 * Two looks at the same picture, line by line. A line that one of them skipped comes from the other,
 * and a line they both saw comes from the one that was surer of it.
 */
export function mergeLooks(first: Rows, second: Rows): Word[][] {
  const lines = (rows: Rows) =>
    rows.flatMap((words) => {
      const box = around(words.map((word) => word.box));
      if (!box) return [];
      const middles = words.map((word) => (word.box.y0 + word.box.y1) / 2).sort((a, b) => a - b);
      const tall = words.map((word) => word.box.y1 - word.box.y0).sort((a, b) => a - b);
      const at = (values: number[]) => values[Math.floor(values.length / 2)];
      const price = words.findLast((word) => AMOUNT.test(word.text));
      // The price matters most, then how much of the name was clear.
      const sure = (price?.confidence ?? 0) / 100 + legibility([words]);
      return [{ words: [...words], middle: at(middles), height: at(tall), sure }];
    });
  const merged = lines(first);
  for (const line of lines(second)) {
    const same = merged.findIndex(
      ({ middle, height }) => Math.abs(middle - line.middle) < Math.min(height, line.height) * 0.6,
    );
    if (same < 0 ? line.sure > 1 : line.sure > merged[same].sure) {
      merged.splice(same < 0 ? merged.length : same, same < 0 ? 0 : 1, line);
    }
  }
  return merged.sort((a, b) => a.middle - b.middle).map(({ words }) => words);
}

/**
 * The part of the picture with print the reader was sure of, and a little room around it. A price
 * counts even when it is faint, or the closer look would lose the whole column.
 */
export function printArea(rows: Rows, { width, height }: { width: number; height: number }): Box {
  const sure = rows
    .flat()
    .filter(
      (word) => isSure(word) || (word.confidence > 30 && /\d{3}|\d[.,]\d/.test(word.text) && AMOUNT.test(word.text)),
    );
  const area = around(sure.map(({ box }) => box));
  if (!area || sure.length < 5) return { x0: 0, y0: 0, x1: width, y1: height };
  const [side, end] = [width * 0.06, height * 0.06];
  return {
    x0: Math.max(0, area.x0 - side),
    y0: Math.max(0, area.y0 - end),
    x1: Math.min(width, area.x1 + side),
    y1: Math.min(height, area.y1 + end),
  };
}

const letters = (text: string) => text.replace(/[^\p{L}]/gu, "").length;

/** Drops specks and rules the reader mistook for writing, and fixes words it was unsure of. */
function cleanName(tokens: readonly Token[]): string {
  const words = tokens
    .filter(({ text, confidence }) => /[\p{L}\d]/u.test(text) || (confidence > 80 && /[&+/]/.test(text)))
    .map(({ text, confidence }) => {
      const word = text.replace(/^[^\p{L}\d(&+]+|[^\p{L}\d).%&+]+$/gu, "");
      return confidence < 88 ? snapToMenu(word) : word;
    })
    .filter(Boolean);
  // So is a short scrap at the end that the reader was unsure of.
  const tail = tokens.at(-1);
  if (words.length > 1 && tail && tail.text.length <= 2 && tail.confidence < 45) words.pop();
  // A lone small letter at the start is a speck from the edge of the paper.
  while (words.length > 1 && /^[a-z|]$/.test(words[0])) words.shift();
  return words.join(" ").replace(/[-.:]+$/, "").trim();
}

type Draft = {
  name: string;
  /** The rest of a long name, printed on the lines below. */
  more: string;
  leading: number | null;
  numbers: Token[];
  box: Box | null;
  confidence: number;
  /** The name ends in a short smudge, which may be a quantity that could not be read. */
  smudged: boolean;
};

/** Splits a row into the name and the numbers printed to its right. */
function toDraft(tokens: readonly Token[]): Draft {
  let end = tokens.length;
  // Specks after the last number, such as the edge of the paper read as "|".
  while (end > 0 && tokens[end - 1].paise === null && letters(tokens[end - 1].text) <= 1) end -= 1;
  if (!tokens.slice(0, end).some((token) => token.paise !== null)) end = tokens.length;
  let start = end;
  while (start > 0 && (tokens[start - 1].paise !== null || /^[x×@*]$/i.test(tokens[start - 1].text))) start -= 1;
  const numbers = tokens.slice(start, end).filter((token) => token.paise !== null);
  let name = tokens.slice(0, start);
  while (name.length > 0 && !/[\p{L}\d]/u.test(name[0].text)) name = name.slice(1);
  let leading: number | null = null;
  const first = name[0] && /^(\d{1,2})[.)x×]?$/i.exec(name[0].text);
  if (first && name.length > 1) {
    leading = Number(first[1]);
    name = name.slice(1);
    if (/^[x×]{1,2}$/i.test(name[0]?.text ?? "") && name.length > 1) name = name.slice(1);
  }
  return {
    name: cleanName(name),
    more: "",
    leading,
    numbers,
    box: around(tokens.map((token) => token.box)),
    confidence: Math.min(100, ...numbers.map((token) => token.confidence)),
    smudged: name.length > 1 && name.at(-1)!.text.length <= 2 && name.at(-1)!.confidence < 75,
  };
}

type Candidate = { qty: number; paise: number; doubt: string | null };
type Priced = { name: string; box: Box | null; options: Candidate[] };

const UNSURE = "The print was hard to read here.";
const MISMATCH = "Quantity times rate does not match the amount.";
const REPAIRED = "One digit was unclear, so this was worked out from the rest of the bill.";

/** The quantity, if it was run together with the rate and splitting them explains the amount. */
function stuckQty(rate: Token, amountPaise: number): number | null {
  const digits = rate.text.replace(/[^\d.]/g, "");
  for (const length of [1, 2]) {
    const qty = Number(digits.slice(0, length));
    const rest = readNumber(digits.slice(length));
    if (qty > 1 && rest && rest.paise > 0 && qty * rest.paise === amountPaise) return qty;
  }
  return null;
}

/** Works out quantity and amount, using quantity times rate to check what was read. */
function price(draft: Draft, leadingIs: "quantity" | "serial" | "name"): Priced | null {
  let { name } = draft;
  let qty = leadingIs === "quantity" ? draft.leading : null;
  if (leadingIs === "name" && draft.leading !== null) name = `${draft.leading} ${name}`;
  const suffix = /\s[x×]\s?(\d{1,2})$/i.exec(name);
  if (qty === null && suffix) {
    qty = Number(suffix[1]);
    name = name.slice(0, suffix.index);
  }

  const numbers = draft.numbers;
  const read = numbers.at(-1)?.paise ?? 0;
  const rate = numbers.at(-2);
  const count = numbers.at(-3);
  const unsure = draft.confidence < 60 || numbers.at(-1)?.fixed ? UNSURE : null;
  /** How many of these fit in the amount, if it is a sensible whole number. */
  const implied = rate?.paise && rate.paise > 0 ? read / rate.paise : 0;
  const impliedQty = Number.isInteger(implied) && implied >= 1 && implied <= 99 ? implied : null;

  let options: Candidate[];
  let used: number;
  if (rate?.paise === 0 && count && count.whole !== null) {
    // The rate was read as nothing, so it cannot vouch for the quantity.
    used = 3;
    options = [{ qty: count.whole, paise: read, doubt: UNSURE }];
  } else if (rate?.paise && count && (count.whole !== null || qty === null)) {
    // Quantity, rate, amount.
    used = 3;
    const worked = count.whole === null ? null : count.whole * rate.paise;
    if (worked === read) options = [{ qty: count.whole!, paise: read, doubt: null }];
    else {
      options = [{ qty: impliedQty ?? count.whole ?? 1, paise: read, doubt: MISMATCH }];
      if (worked !== null) options.push({ qty: count.whole!, paise: worked, doubt: REPAIRED });
    }
  } else if (rate?.paise && qty !== null) {
    // The quantity came first, so this is rate, amount.
    used = 2;
    const worked = qty * rate.paise;
    options =
      worked === read
        ? [{ qty, paise: read, doubt: null }]
        : [
            { qty, paise: read, doubt: MISMATCH },
            { qty, paise: worked, doubt: REPAIRED },
          ];
  } else if (rate && rate.whole !== null && rate.paise !== read) {
    // Quantity, amount.
    used = 2;
    options = [{ qty: rate.whole, paise: read, doubt: unsure }];
  } else if (rate?.paise && stuckQty(rate, read) !== null) {
    // "3 35.00" was read as "335.00". Three times 35 makes the amount, so that is what it says.
    used = 2;
    options = [{ qty: stuckQty(rate, read)!, paise: read, doubt: null }];
  } else if (rate && impliedQty !== null) {
    // The quantity itself was lost, and rate and amount give it back.
    used = 2;
    if (draft.smudged) name = name.replace(/\s\S{1,2}$/, "");
    options = [{ qty: impliedQty, paise: read, doubt: null }];
  } else {
    used = 1;
    options = [{ qty: qty ?? 1, paise: read, doubt: unsure }];
  }

  // Numbers that were not needed belong to the name, as in "Chicken 65".
  const spare = numbers.slice(0, numbers.length - used).map((token) => token.text);
  name = [name, ...spare].join(" ").trim() + draft.more;
  name = name.charAt(0).toUpperCase() + name.slice(1);
  options = options.filter((option) => option.paise > 0);
  return letters(name) < 2 || options.length === 0 ? null : { name, box: draft.box, options };
}

/** Tries the readings in doubt until the lines add up to one of the printed totals. */
function settle(
  items: readonly Priced[],
  target: (foodPaise: number) => boolean,
): Candidate[] | null {
  const choices = items.map((item) => item.options);
  const open = choices.map((options, index) => (options.length > 1 ? index : -1)).filter((i) => i >= 0);
  if (open.length > 12) return null;
  const tries = Array.from({ length: 1 << open.length }, (_, bits) => bits).sort(
    (a, b) => a.toString(2).replace(/0/g, "").length - b.toString(2).replace(/0/g, "").length,
  );
  for (const bits of tries) {
    const picked = choices.map((options, index) => {
      const at = open.indexOf(index);
      return options[at >= 0 && bits & (1 << at) ? 1 : 0];
    });
    if (target(sum(picked.map((option) => option.paise)))) return picked;
  }
  return null;
}

const isHeading = (text: string) => new Set(text.toLowerCase().match(HEADINGS) ?? []).size >= 2;
const DATE =
  /\b\d{1,2}(?:[-/.]\d{1,2}[-/.]|[-/. ]?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-/., ]*)\d{2,4}\b/i;
const TIME = /\b\d{1,2}:\d{2}(?::\d{2})?(?:\s?[ap]m)?\b/i;

/**
 * Drops specks, which are creases, or the edge of the paper or the table read as writing. Left of
 * the printing a little doubt is enough. Among it, only what the reader could hardly see goes.
 */
function withoutSpecks(rows: readonly (readonly Word[])[]): Word[][] {
  const starts = rows
    .flatMap((row) => row.find((word) => letters(word.text) >= 3)?.box.x0 ?? [])
    .sort((a, b) => a - b);
  const margin = starts[Math.floor(starts.length * 0.2)] ?? 0;
  return rows.map((row) =>
    row.filter(
      ({ text, confidence, box }) => !(text.length <= 2 && confidence < (box.x1 < margin ? 60 : 30)),
    ),
  );
}

type Rows = readonly (readonly Word[])[];

/** Something other than a digit in front of an amount. A minus or "x2" is not a currency sign. */
const SIGN_AS_SYMBOL = /^[^\d\s.,\-~(x×@#\u2013\u2014\u2212](?=\d)/i;
/** Real digits are read evenly. A rupee sign read as a digit is a little less sure than the rest. */
const WEAK = 0.6;

/** A rupee sign with a space after it. Real quantities are read surely. */
const isLoneSign = ({ text, confidence }: Word) =>
  /^[₹$¥€£%]$/.test(text) || (confidence < 60 && /^(\d|[^\d\s]{1,2})$/.test(text));

/**
 * The reader has never learned the rupee sign. It either returns another character for it, so
 * "₹538.00" comes back as "3538.00", or swallows it into the first digit, which then looks twice as
 * wide. This finds the amounts whose first character is really the sign. Null when the bill shows
 * no trace of one, which is only decided from all its amounts together.
 */
function findSigns(rows: Rows): { sure: Set<Word>; possible: Word[] } | null {
  const sure = new Set<Word>();
  const possible: Word[] = [];
  let amounts = 0;
  let signed = 0;
  let seen = 0;
  for (const row of rows) {
    const last = row.findLast((word) => /\d/.test(word.text));
    for (const [index, word] of row.entries()) {
      if (!AMOUNT.test(word.text) || !(/[.,]\d{2}(\/-?)?$/.test(word.text) || word === last)) continue;
      if (/^\D?\d?$|^\d{6,}$/.test(word.text)) continue; // A count, or a PIN code in the address.
      amounts += 1;
      const before = row[index - 1];
      if (before && isLoneSign(before)) {
        sure.add(before);
        seen += 1;
      } else if (SIGN_AS_SYMBOL.test(word.text)) {
        sure.add(word);
        seen += 1;
      } else if (word.wideStart) {
        signed += 1;
        seen += 1;
      }
      else if (/^\d{2}/.test(word.text)) {
        possible.push(word);
        if ((word.weakStart ?? 0) > WEAK) sure.add(word);
      }
    }
  }
  signed += sure.size;
  // Blurred digits look weak too. Unless signs were seen as signs, nearly every amount has to.
  return signed >= 2 && signed >= amounts * (seen >= 2 ? 0.5 : 0.8) ? { sure, possible } : null;
}

const withoutSigns = (rows: Rows, signs: ReadonlySet<Word>): Rows =>
  rows.map((row) =>
    row.flatMap((word) => {
      if (!signs.has(word)) return [word];
      if (isLoneSign(word)) return [];
      // The reader's doubt was about the sign, so it says nothing about the rest.
      const confidence = Math.max(word.confidence, 90);
      return [{ ...word, text: word.text.slice(1), confidence }];
    }),
  );

/** Every way to change none, then one, then two of these. */
function changes(words: readonly Word[]): Word[][][] {
  const pairs = words.flatMap((word, index) => words.slice(index + 1).map((other) => [word, other]));
  return [[[]], words.map((word) => [word]), words.length > 24 ? [] : pairs];
}

/** CGST and SGST are always the same amount, so a reading where they differ is wrong. */
const halvesAgree = ({ charges }: ReadBill) =>
  new Set(charges.filter(({ label }) => /\b[cs]gst\b/i.test(label)).map(({ paise }) => paise)).size < 2;

/** Turns rows of words, top to bottom, into a bill. Lines it cannot be sure of carry a doubt. */
export function readReceipt(read: Rows): ReadBill {
  const rows = read.map((row) => row.flatMap(unstick));
  const signs = findSigns(rows);
  if (!signs) return readRows(rows);

  const readWith = (changed: readonly Word[]) => {
    const picked = new Set(signs.sure);
    for (const word of changed) if (!picked.delete(word)) picked.add(word);
    return readRows(withoutSigns(rows, picked));
  };
  // The bill's own sums decide which digits were rupee signs. The closest calls are tried first.
  const closest = signs.possible.toSorted(
    (a, b) => Math.abs((a.weakStart ?? 0) - WEAK) - Math.abs((b.weakStart ?? 0) - WEAK),
  );
  for (const tries of changes(closest)) {
    const found = tries
      .map((changed) => ({ changed, bill: readWith(changed) }))
      .filter(({ bill }) => addsUp(bill) && halvesAgree(bill));
    if (found.length === 0) continue;
    // If more than one line could explain the total, all of them are marked for a look.
    const heights = found.flatMap(({ changed }) =>
      changed.map(({ box }) => (box.y0 + box.y1) / 2),
    );
    const { bill } = found[0];
    return {
      ...bill,
      items: bill.items.map((item) =>
        heights.some((y) => item.box !== null && y > item.box.y0 && y < item.box.y1)
          ? { ...item, doubt: REPAIRED }
          : item,
      ),
    };
  }
  const plain = readRows(rows);
  return addsUp(plain) ? plain : readWith([]);
}

function readRows(rows: Rows): ReadBill {
  const lines = withoutSpecks(rows)
    .map((row) => {
      const tokens = toTokens(row);
      return { tokens, text: row.map((word) => word.text).join(" "), draft: toDraft(tokens) };
    })
    .filter(({ text }) => /[\p{L}\d]/u.test(text));

  const heading = lines.findIndex(({ text }) => isHeading(text));
  const kind = ({ text, draft, tokens }: (typeof lines)[number]) => {
    if (TAX_NUMBER.test(text) || /\b(invoice|receipt)\b/i.test(text)) return "note";
    if (draft.numbers.length === 0) {
      // A charge or total whose amount could not be read still marks where the food ends.
      if (CHARGE.test(text)) return "charge";
      if (SUBTOTAL.test(text) || TOTAL.test(text) || PLAIN_TOTAL.test(text)) return "note";
      return legibility([tokens]) < 0.5 ? "note" : "text"; // Smudges are not part of a name.
    }
    if (SUBTOTAL.test(text)) return "subtotal";
    if (TOTAL.test(text)) return "total";
    if (PLAIN_TOTAL.test(text)) return "plain total";
    if (CHARGE.test(text)) return "charge";
    // A crease or a fuzzy logo can end in a stray digit, which is not a price.
    if (legibility([tokens]) < 0.5 && /^\D*\d{1,2}\D*$/.test(draft.numbers.at(-1)!.text)) return "note";
    // The times sign in "2 x 420.00" is sometimes read as "xX", which is not a dish.
    return letters(draft.name) >= 2 && !/^[x×\s]+$/i.test(draft.name) ? "item" : "numbers";
  };
  const kinds = lines.map(kind);

  // The food stops at the first total or charge, and everything after the final total is a footer.
  const finals = kinds.flatMap((value, index) => (value === "total" ? [index] : []));
  const plains = kinds.flatMap((value, index) => (value === "plain total" ? [index] : []));
  const end = finals.at(0) ?? plains.at(-1) ?? lines.length;
  const isMoneyRow = (value: string) => value !== "item" && value !== "numbers" && value !== "text" && value !== "note";
  let foodEnd = kinds.findIndex((value, index) => index > heading && isMoneyRow(value));
  if (foodEnd < 0) foodEnd = lines.length;

  // With no headings, an address or a bill number above the food can look like an item. If most
  // prices are printed with paise, the food starts at the first one that is.
  const hasPaise = (index: number) => lines[index].tokens.some(({ text }) => /\d[.,]\d{2}$/.test(text));
  const itemRows = kinds.flatMap((value, index) =>
    value === "item" && index > heading && index < foodEnd ? [index] : [],
  );
  const withPaise = itemRows.filter(hasPaise);
  const foodStart =
    heading >= 0 ? heading + 1 : withPaise.length * 2 > itemRows.length ? withPaise[0] : 0;

  const drafts: Draft[] = [];
  let firstItem = lines.length;
  let waiting: Draft | null = null;
  for (let index = heading + 1; index < foodEnd; index += 1) {
    const { draft, text, tokens } = lines[index];
    if (index < foodStart && kinds[index] === "item") continue;
    // A six digit number with no comma is a PIN code, not a price.
    if (heading < 0 && drafts.length === 0 && /^\d{6}$/.test(tokens.at(-1)?.text ?? "")) continue;
    if (kinds[index] === "item") {
      // With no headings to go by, dates and bill numbers above the food look like items.
      if (heading < 0 && (DATE.test(text) || TIME.test(text) || /\b(table|tbl|bill|order|kot|token|ph|phone|mob|covers|pax|no)\b/i.test(text))) continue;
      drafts.push(draft);
      firstItem = Math.min(firstItem, index);
      waiting = null;
    } else if (kinds[index] === "text" && letters(draft.name) >= 2 && heading + 1 <= index) {
      const next = kinds.slice(index + 1, foodEnd).find((value) => value !== "note");
      if (next === "numbers") waiting = draft;
      // "Kesar Lassi Tie60/-" is a dish with a spoilt amount, not the rest of the name above. The
      // payer is told how much is missing.
      else if (/\d\/-?$/.test(tokens.at(-1)!.text)) continue;
      else {
        const last = drafts.at(-1);
        const shouting = draft.name === draft.name.toUpperCase();
        // A long name carries on below. A line in capitals among normal names is a menu section.
        if (last && (!shouting || last.name === last.name.toUpperCase())) {
          last.more = `${last.more} ${draft.name}`;
          last.box = around([last.box, draft.box].filter((box): box is Box => box !== null));
        }
      }
    } else if (kinds[index] === "numbers" && waiting) {
      drafts.push({
        ...draft,
        name: waiting.name,
        numbers: lines[index].tokens.filter((token) => token.paise !== null),
        leading: null,
        box: around([waiting.box, draft.box].filter((box): box is Box => box !== null)),
      });
      waiting = null;
    }
  }

  // What a number in front of the name means: a count of 1, 2, 3 down the page is serial numbers,
  // and one on only a few lines is part of the name, as in "7 Up".
  const leads = drafts.map((draft) => draft.leading).filter((lead): lead is number => lead !== null);
  const headingText = heading >= 0 ? lines[heading].text : "";
  const counting =
    leads.length > 1 && leads.every((lead, index) => index === 0 || lead === leads[index - 1] + 1);
  const leadingIs = /^\W*(qty|quantity)/i.test(headingText)
    ? "quantity"
    : counting || /^\W*(s|#|no)/i.test(headingText)
      ? "serial"
      : heading >= 0 && leads.length * 2 < drafts.length
        ? "name"
        : "quantity";
  const priced = drafts
    .map((draft) => price(draft, leadingIs))
    .filter((item): item is Priced => item !== null);

  const charges = lines
    .slice(foodEnd, end)
    .filter((_, index) => kinds[foodEnd + index] === "charge")
    .flatMap(({ text, draft, tokens }): Charge[] => {
      const paid = draft.numbers.at(-1);
      if (!paid || paid.paise === null || /%\W*$/.test(text)) return [];
      const label = cleanName(tokens.filter((token) => !draft.numbers.includes(token))).replace(/^\d /, "");
      const paise = LESS.test(text) ? -Math.abs(paid.paise) : paid.paise;
      return paise === 0 ? [] : [{ label: label || "Charge", paise }];
    });

  const totalAt = finals.length > 0 ? finals : plains.slice(-1);
  const totals = totalAt
    .map((index) => lines[index].draft.numbers.at(-1)?.paise ?? 0)
    .filter((paise) => paise > 0);
  const subtotals = kinds.flatMap((value, index) =>
    value === "subtotal" || (value === "plain total" && !totalAt.includes(index))
      ? [lines[index].draft.numbers.at(-1)?.paise ?? 0]
      : [],
  );
  let extra = sum(charges.map((charge) => charge.paise));

  let picked = settle(priced, (food) => totals.includes(food + extra));
  // CGST and SGST are always the same amount. If one could not be read, the other gives it back,
  // but only when that makes the whole bill add up.
  const halves = charges.filter(({ label }) => /\b[cs]gst\b/i.test(label));
  if (!picked && halves.length === 1) {
    picked = settle(priced, (food) => totals.includes(food + extra + halves[0].paise));
    if (picked) {
      const found = /\bcgst\b/i.test(halves[0].label);
      const twin = {
        label: halves[0].label.replace(/\b[cs]gst\b/i, found ? "SGST" : "CGST"),
        paise: halves[0].paise,
      };
      charges.splice(charges.indexOf(halves[0]) + (found ? 1 : 0), 0, twin);
      extra += twin.paise;
    }
  }
  let total = picked
    ? sum(picked.map((option) => option.paise)) + extra
    : (totals.at(-1) ?? null);
  let kept = charges;
  if (!picked && charges.length > 0) {
    // Some bills print the tax for information when prices already include it.
    picked = settle(priced, (food) => totals.includes(food));
    if (picked) {
      kept = [];
      total = sum(picked.map((option) => option.paise));
    }
  }
  const agreed = picked !== null;
  picked ??= settle(priced, (food) => subtotals.includes(food));

  const top = lines.slice(0, Math.max(heading, 0) || Math.min(4, lines.length));
  const title = top.find(
    ({ text, tokens, draft }) =>
      letters(text) >= 4 && draft.numbers.length === 0 && sum(tokens.map((t) => t.confidence)) / tokens.length > 60,
  );
  const above = lines
    .slice(0, heading >= 0 ? heading : firstItem)
    .map(({ text }) => text)
    .join("  ");
  const when = [DATE.exec(above)?.[0], TIME.exec(above)?.[0]].filter(Boolean).join(", ");

  return {
    restaurant: title ? title.tokens.map((t) => t.text).filter((t) => /[\p{L}\d&]/u.test(t)).join(" ").slice(0, 48) : "",
    printed: when,
    items: priced.map(({ name, box, options }, index) => {
      const choice = picked?.[index] ?? options[0];
      // Once every line adds up to the printed total, a faint line has been proved right.
      const doubt = agreed && choice.doubt !== REPAIRED ? null : choice.doubt;
      return { name: name.slice(0, 40), qty: choice.qty, paise: choice.paise, box, doubt };
    }),
    charges: kept,
    totalPaise: total,
  };
}
