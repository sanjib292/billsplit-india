"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import type { Bill } from "./bills";
import { parseSession, type Session } from "./session";
import { DEMO_PAYEE_NAME, DEMO_UPI_ID } from "./upi";

/**
 * Everything is saved on this device only. If the browser blocks storage (some private windows do),
 * the app keeps working from memory until the tab closes.
 */
const PREFIX = "billsplit:v1:";
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function read(key: string): string | null {
  const held = memory.get(key);
  if (held !== undefined) return held;
  try {
    return window.localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(PREFIX + key, value);
    memory.delete(key);
  } catch {
    memory.set(key, value);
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

function useSaved(key: string): string | null {
  const snapshot = useCallback(() => read(key), [key]);
  return useSyncExternalStore(subscribe, snapshot, nothingSaved);
}

export type UpdateSession = (change: (session: Session) => Session) => void;

export function useSession(bill: Bill): [Session, UpdateSession] {
  const key = `bill:${bill.id}`;
  const raw = useSaved(key);
  const session = useMemo(() => parseSession(raw, bill), [raw, bill]);
  const update = useCallback<UpdateSession>(
    (change) => write(key, JSON.stringify(change(parseSession(read(key), bill)))),
    [key, bill],
  );
  return [session, update];
}

export type Payee = { upiId: string; name: string };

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
