"use client";

import { useMemo, useRef, useState } from "react";
import { read, remove, useSaved, write } from "../store";
import { joinTable, LiveError, sayPaid, seeTable, tapDish, type LiveProblem, type Seat } from "./api";
import { applyChange, type LiveTable } from "./table";
import { usePolling } from "./use-polling";

const keyOf = (table: string) => `seat:${table}`;

function parseSeat(raw: string | null): Seat | null {
  try {
    const seat = JSON.parse(raw ?? "null") as Partial<Seat> | null;
    return seat?.person && seat.key ? (seat as Seat) : null;
  } catch {
    return null;
  }
}

/** One friend's place at a live table, on their own phone. */
export function useSeat(id: string) {
  const raw = useSaved(keyOf(id));
  const seat = useMemo(() => parseSeat(raw), [raw]);
  const [table, setTable] = useState<LiveTable | null>(null);
  const [problem, setProblem] = useState<LiveProblem | null>(null);
  /** Taps the table has not confirmed yet. They show at once, and are sent again if they fail. */
  const waiting = useRef(new Map<string, boolean>());
  const [unsent, setUnsent] = useState<[string, boolean][]>([]);
  const busy = useRef(false);
  const last = useRef("");

  function take(next: LiveTable): boolean {
    const text = JSON.stringify(next);
    const news = text !== last.current;
    last.current = text;
    if (news) setTable(next);
    setUnsent([...waiting.current]);
    setProblem(null);
    return news;
  }

  function fail(error: unknown) {
    const found = error instanceof LiveError ? error.problem : "offline";
    if (found === "gone") {
      waiting.current.clear();
      setUnsent([]);
      remove(keyOf(id));
    }
    setProblem(found);
  }

  async function sync(): Promise<boolean> {
    if (busy.current) return false;
    busy.current = true;
    try {
      let latest: LiveTable | null = null;
      do {
        const me = parseSeat(read(keyOf(id)));
        const [next] = waiting.current;
        if (next && me) {
          latest = await tapDish(id, me, ...next);
          if (waiting.current.get(next[0]) === next[1]) waiting.current.delete(next[0]);
        } else {
          latest = await seeTable(id);
          if (me && !latest.session.people.some(({ id: person }) => person === me.person)) {
            throw new LiveError("gone");
          }
        }
      } while (waiting.current.size > 0);
      return take(latest);
    } catch (error) {
      fail(error);
      return false;
    } finally {
      busy.current = false;
    }
  }
  usePolling(problem !== "closed", sync);

  async function join(who: { person: string } | { name: string }) {
    try {
      const joined = await joinTable(id, who);
      write(keyOf(id), JSON.stringify(joined.seat));
      take(joined.table);
    } catch (error) {
      fail(error);
    }
  }

  function tap(item: string, on: boolean) {
    waiting.current.set(item, on);
    setUnsent([...waiting.current]);
    void sync();
  }

  async function paid(paise: number) {
    if (!seat) return;
    try {
      take(await sayPaid(id, seat, paise));
    } catch (error) {
      fail(error);
    }
  }

  const me = seat?.person;
  const shown = useMemo(() => {
    if (!table || !me) return table;
    const picks = (want: boolean) =>
      unsent.filter(([, on]) => on === want).map(([item]): [string, string] => [item, me]);
    return { ...table, ...applyChange(table, { on: picks(true), off: picks(false) }) };
  }, [table, unsent, me]);

  return { table: shown, me, problem, join, tap, paid };
}
