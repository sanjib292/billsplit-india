"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Bill } from "./bills";
import { parseDraft, PHOTO_BILL_ID, toBill, type Draft } from "./photo/draft";
import type { Payee } from "./live/table";
import { parseSession, type Session } from "./session";
import { DEMO_PAYEE_NAME, DEMO_UPI_ID } from "./upi";

/**
 * Everything here is saved on this device. A bill goes online only when its payer opens a live
 * table. If the browser blocks storage (some private windows do), the app keeps working from memory
 * until the tab closes.
 */
const PREFIX = "billsplit:v1:";
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

export function read(key: string): string | null {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(PREFIX + key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
  }
  listeners.forEach((listener) => listener());
}

export function remove(key: string): void {
  memory.delete(key);
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch {
    // Storage is blocked, so it was only ever in memory.
  }
  listeners.forEach((listener) => listener());
}

export function clearSaved(): void {
  memory.clear();
  try {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // Storage is blocked, so there was nothing saved to clear.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

const nothingSaved = () => null;

export function useSaved(key: string): string | null {
  const snapshot = useCallback(() => read(key), [key]);
  return useSyncExternalStore(subscribe, snapshot, nothingSaved);
}

export type UpdateSession = (change: (session: Session) => Session) => void;

/** Where a bill's live table is saved. Each photo has its own, since all photo bills share one id. */
export const liveKey = (id: string) => `live:${id}`;

const sessionKey = (bill: Bill) => `bill:${bill.id}`;
export const readSession = (bill: Bill) => parseSession(read(sessionKey(bill)), bill);
export function writeSession(bill: Bill, session: Session): void {
  const next = JSON.stringify(session);
  if (next !== read(sessionKey(bill))) write(sessionKey(bill), next);
}

export function useSession(bill: Bill): [Session, UpdateSession] {
  const raw = useSaved(sessionKey(bill));
  const session = useMemo(() => parseSession(raw, bill), [raw, bill]);
  const update = useCallback<UpdateSession>(
    (change) => writeSession(bill, change(readSession(bill))),
    [bill],
  );
  return [session, update];
}

const always = () => true;
const never = () => false;

/** False while the page is still the plain HTML from the server, before saved data can be read. */
export const useReady = () => useSyncExternalStore(subscribe, always, never);

/**
 * The photo bill is saved as the draft it was checked from, so it can be opened and fixed again.
 * `checking` is the one being checked now, and `bill` is the one being split.
 */
const CHECKING = "photo:checking";
const CHECKED = "photo:checked";

export function useChecking(): Draft | null {
  const checking = useSaved(CHECKING);
  const checked = useSaved(CHECKED);
  return useMemo(() => parseDraft(checking) ?? parseDraft(checked), [checking, checked]);
}

export const saveChecking = (draft: Draft) => write(CHECKING, JSON.stringify(draft));

/** Starts splitting this bill. Who had what is kept if it is the same photo, only corrected. */
export function finishChecking(draft: Draft): void {
  const before = parseDraft(read(CHECKED));
  if (before?.scanId !== draft.scanId) {
    remove(`bill:${PHOTO_BILL_ID}`);
    // Friends at the last bill's table keep it until it ends. They never see this one.
    if (before) remove(liveKey(before.scanId));
  }
  write(CHECKED, JSON.stringify(draft));
  remove(CHECKING);
}

export function usePhotoBill(): Bill | null {
  const raw = useSaved(CHECKED);
  return useMemo(() => {
    const draft = parseDraft(raw);
    try {
      return draft && toBill(draft);
    } catch {
      return null;
    }
  }, [raw]);
}

export const readPayee = () => parsePayee(read("payee"));

function parsePayee(raw: string | null): Payee {
  const demo = { upiId: DEMO_UPI_ID, name: DEMO_PAYEE_NAME };
  if (raw === null) return demo;
  try {
    const saved = JSON.parse(raw) as Partial<Payee> | null;
    return typeof saved?.upiId === "string" && typeof saved.name === "string"
      ? { upiId: saved.upiId, name: saved.name }
      : demo;
  } catch {
    return demo;
  }
}

export function usePayee(): [Payee, (payee: Payee) => void] {
  const raw = useSaved("payee");
  const payee = useMemo(() => parsePayee(raw), [raw]);
  const save = useCallback((next: Payee) => write("payee", JSON.stringify(next)), []);
  return [payee, save];
}
