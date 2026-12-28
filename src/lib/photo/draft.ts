import type { Bill } from "../bills";
import type { Box } from "./prepare";
import type { ReadBill } from "./receipt";

/** The one bill that came from the payer's own photo. It lives at /bill/photo. */
export const PHOTO_BILL_ID = "photo";
export const MAX_ITEMS = 60;
export const MAX_QTY = 99;
export const MAX_LINE_PAISE = 10_00_000_00;

export type DraftItem = {
  id: string;
  name: string;
  qty: number;
  /** For the whole line, not for one. */
  paise: number;
  /** Why a person should look at this line, or null if it has been checked. */
  doubt: string | null;
  /** Where the line is on the photo. */
  box: Box | null;
};
export type DraftCharge = { id: string; label: string; paise: number };

/** What was read from the photo, while the payer checks it. */
export type Draft = {
  scanId: string;
  restaurant: string;
  printed: string;
  items: DraftItem[];
  charges: DraftCharge[];
  totalPaise: number | null;
};

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

export function startDraft(read: ReadBill, scanId: string): Draft {
  return {
    scanId,
    restaurant: read.restaurant,
    printed: read.printed,
    items: read.items.slice(0, MAX_ITEMS).map((item, index) => ({ id: `i${index + 1}`, ...item })),
    charges: read.charges.map((charge, index) => ({ id: `c${index + 1}`, ...charge })),
    totalPaise: read.totalPaise,
  };
}

export const emptyDraft = (scanId: string): Draft =>
  startDraft({ restaurant: "", printed: "", items: [], charges: [], totalPaise: null }, scanId);

/** Never used twice, so a new line cannot pick up the people who were on a removed one. */
export const newLineId = () => `n${Date.now().toString(36)}`;

export function linesTotal(draft: Pick<Draft, "items" | "charges">): number {
  return sum(draft.items.map((item) => item.paise)) + sum(draft.charges.map((line) => line.paise));
}

/** What the printed total has that the lines do not. Null if no total was read. */
export function missingPaise(draft: Draft): number | null {
  return draft.totalPaise === null ? null : draft.totalPaise - linesTotal(draft);
}

export const isReady = (draft: Draft) =>
  draft.items.length > 0 && missingPaise(draft) === 0 && (draft.totalPaise ?? 0) > 0;

export function toBill(draft: Draft): Bill {
  if (!isReady(draft)) throw new RangeError("The lines have to add up to the total first");
  return {
    id: PHOTO_BILL_ID,
    scanId: draft.scanId,
    restaurant: draft.restaurant.trim() || "Your bill",
    occasion: "From your photo",
    printed: draft.printed,
    items: draft.items.map(({ id, name, qty, paise }) => ({
      id,
      name,
      qty,
      unitPaise: Math.round(paise / qty),
      linePaise: paise,
    })),
    charges: draft.charges.map(({ label, paise }) => ({ label, paise })),
    totalPaise: linesTotal(draft),
    friends: [],
    tipPaise: 0,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === "string";
const isPaise = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Math.abs(value as number) <= MAX_LINE_PAISE * MAX_ITEMS;
const isBox = (value: unknown): value is Box =>
  isRecord(value) && ["x0", "y0", "x1", "y1"].every((side) => Number.isFinite(value[side]));

const isItem = (value: unknown): value is DraftItem =>
  isRecord(value) &&
  isText(value.id) &&
  isText(value.name) &&
  Number.isInteger(value.qty) &&
  (value.qty as number) >= 1 &&
  isPaise(value.paise) &&
  value.paise > 0 &&
  (value.doubt === null || isText(value.doubt)) &&
  (value.box === null || isBox(value.box));

const isCharge = (value: unknown): value is DraftCharge =>
  isRecord(value) && isText(value.id) && isText(value.label) && isPaise(value.paise);

/** Reads what was saved on this device. Null if there is nothing usable, never a broken draft. */
export function parseDraft(raw: string | null): Draft | null {
  if (raw === null) return null;
  try {
    const saved: unknown = JSON.parse(raw);
    const usable =
      isRecord(saved) &&
      isText(saved.scanId) &&
      isText(saved.restaurant) &&
      isText(saved.printed) &&
      Array.isArray(saved.items) &&
      saved.items.length <= MAX_ITEMS &&
      saved.items.every(isItem) &&
      Array.isArray(saved.charges) &&
      saved.charges.every(isCharge) &&
      (saved.totalPaise === null || isPaise(saved.totalPaise));
    return usable ? (saved as unknown as Draft) : null;
  } catch {
    return null;
  }
}
