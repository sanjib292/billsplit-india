"use client";

import { useCallback, useMemo, useState } from "react";
import type { Bill } from "../bills";
import type { Session } from "../session";
import {
  liveKey,
  read,
  readPayee,
  readSession,
  remove,
  usePayee,
  useSaved,
  useSession,
  write,
  writeSession,
  type UpdateSession,
} from "../store";
import { changeTable, closeTable, LiveError, openTable, seeTable, type HostKey, type LiveProblem } from "./api";
import { applyChange, changesBetween, isNothing, type LiveTable, type Payee, type Shared } from "./table";
import { usePolling } from "./use-polling";

/** What the table said last, kept so taps made with no signal can still be sent later. */
type Saved = { host: HostKey; base: Shared; here: string[]; saysPaid: Record<string, number> };

const keyOf = (bill: Bill) => liveKey(bill.scanId ?? bill.id);

function parseSaved(raw: string | null): Saved | null {
  try {
    const saved = JSON.parse(raw ?? "null") as Partial<Saved> | null;
    return saved?.host?.table && saved.host.key && saved.base?.session && saved.here && saved.saysPaid
      ? (saved as Saved)
      : null;
  } catch {
    return null;
  }
}

const local = (bill: Bill): Shared => ({ bill, payee: readPayee(), session: readSession(bill) });

/** Saves what the table says. The bill and where to pay only ever come from this phone. */
function keep(bill: Bill, host: HostKey, sent: Shared, table: LiveTable, later: Shared): boolean {
  const base = { bill: sent.bill, payee: sent.payee, session: table.session };
  const saved: Saved = { host, base, here: table.here, saysPaid: table.saysPaid };
  const text = JSON.stringify(saved);
  const news = text !== read(keyOf(bill));
  if (news) write(keyOf(bill), text);
  // Anything tapped while the answer was on its way stays on top.
  writeSession(bill, applyChange(base, changesBetween(sent, later)).session);
  return news;
}

const running = new Map<string, boolean>();

/** Sends what changed on this phone and takes in what changed on the others. One at a time. */
async function sync(bill: Bill): Promise<boolean> {
  if (running.has(bill.id)) {
    running.set(bill.id, true); // Ask the one that is running to go round again.
    return false;
  }
  let news = false;
  try {
    do {
      running.set(bill.id, false);
      const saved = parseSaved(read(keyOf(bill)));
      if (!saved) return news;
      const sent = local(bill);
      const change = changesBetween(saved.base, sent);
      const table = isNothing(change)
        ? await seeTable(saved.host.table)
        : await changeTable(saved.host, change);
      if (parseSaved(read(keyOf(bill)))?.host.key !== saved.host.key) return news; // Closed meanwhile.
      news = keep(bill, saved.host, sent, table, local(bill)) || news;
    } while (running.get(bill.id));
    return news;
  } finally {
    running.delete(bill.id);
  }
}

export type Live = {
  /** Null while the bill is only on this phone. */
  link: string | null;
  here: string[];
  saysPaid: Record<string, number>;
  problem: LiveProblem | null;
  opening: boolean;
  open: () => Promise<void>;
  /** False if there is no signal. The table is then still open, and `problem` says so. */
  close: () => Promise<boolean>;
};

/** The bill as the payer sees it: from this phone alone, or in step with everyone at the table. */
export function useHost(bill: Bill): {
  session: Session;
  update: UpdateSession;
  payee: Payee;
  setPayee: (payee: Payee) => void;
  live: Live;
} {
  const [session, updateHere] = useSession(bill);
  // A changed UPI ID goes along with the next check, not letter by letter.
  const [payee, setPayee] = usePayee();
  const raw = useSaved(keyOf(bill));
  const saved = useMemo(() => parseSaved(raw), [raw]);
  const [problem, setProblem] = useState<LiveProblem | null>(null);
  const [opening, setOpening] = useState(false);
  const isOpen = saved !== null;

  const catchUp = useCallback(async () => {
    try {
      const news = await sync(bill);
      setProblem(null);
      return news;
    } catch (error) {
      const found = error instanceof LiveError ? error.problem : "offline";
      if (found === "closed") {
        if (read(keyOf(bill)) === null) return false; // The payer closed it a moment ago.
        remove(keyOf(bill));
      }
      setProblem(found);
      return false;
    }
  }, [bill]);
  usePolling(isOpen, catchUp);

  const update = useCallback<UpdateSession>(
    (change) => {
      updateHere(change);
      if (isOpen) void catchUp();
    },
    [updateHere, isOpen, catchUp],
  );

  async function open() {
    setOpening(true);
    setProblem(null);
    try {
      const sent = local(bill);
      const { host, table } = await openTable(sent);
      keep(bill, host, sent, table, local(bill));
    } catch (error) {
      setProblem(error instanceof LiveError ? error.problem : "offline");
    } finally {
      setOpening(false);
    }
  }

  async function close() {
    if (!saved) return true;
    try {
      await closeTable(saved.host);
      remove(keyOf(bill));
      setProblem(null);
      return true;
    } catch (error) {
      setProblem(error instanceof LiveError ? error.problem : "offline");
      return false;
    }
  }

  return {
    session,
    update,
    payee,
    setPayee,
    live: {
      link: saved && `${window.location.origin}/table#${saved.host.table}`,
      here: saved?.here ?? [],
      saysPaid: saved?.saysPaid ?? {},
      problem,
      opening,
      open,
      close,
    },
  };
}
