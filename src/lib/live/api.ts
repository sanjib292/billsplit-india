import type { Shared, Change, LiveTable } from "./table";
import { parseTable, picksOf } from "./table";

/** Both are public by design. They are set when Amplify builds the site, and empty without a backend. */
const URL_BASE = process.env.BACKEND_URL ?? "";
const KEY = process.env.BACKEND_KEY ?? "";

/** Without a backend the app still does everything on one phone, so the feature just stays away. */
export const canGoLive = URL_BASE !== "" && KEY !== "";

/** The free database falls asleep when nobody uses it, and takes a few seconds to wake. */
const PATIENCE = 20_000;

export type LiveProblem =
  | "closed" // Closed by the payer, or a day old.
  | "gone" // The payer took this friend off the bill.
  | "taken" // Someone already has that name.
  | "full"
  | "busy"
  | "offline";

const KNOWN: readonly string[] = ["closed", "gone", "taken", "full", "busy"];

export class LiveError extends Error {
  constructor(readonly problem: LiveProblem) {
    super(problem);
  }
}

async function call(name: string, body: Record<string, unknown>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${URL_BASE}/rest/rpc/${name}`, {
      method: "POST",
      headers: { apikey: KEY, "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PATIENCE),
    });
  } catch {
    throw new LiveError("offline");
  }
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) return answer;
  const message = (answer as { message?: unknown } | null)?.message;
  throw new LiveError(
    typeof message === "string" && KNOWN.includes(message) ? (message as LiveProblem) : "offline",
  );
}

function open(value: unknown): LiveTable {
  const table = parseTable(value);
  if (!table) throw new LiveError("closed");
  return table;
}

export type HostKey = { table: string; key: string };
export type Seat = { person: string; key: string };

export async function openTable({ bill, payee, session }: Shared) {
  const answer = (await call("open_table", {
    p_bill: bill,
    p_payee: payee,
    p_tip: session.tipPaise,
    p_people: session.people,
    p_picks: picksOf(session),
  })) as HostKey & { view: unknown };
  return { host: { table: answer.table, key: answer.key }, table: open(answer.view) };
}

export const seeTable = async (table: string) => open(await call("see_table", { p_table: table }));

export const changeTable = async ({ table, key }: HostKey, change: Change) =>
  open(await call("host_change", { p_table: table, p_key: key, p_change: change }));

export const closeTable = ({ table, key }: HostKey) =>
  call("close_table", { p_table: table, p_key: key });

export async function joinTable(table: string, who: { person: string } | { name: string }) {
  const answer = (await call("join_table", {
    p_table: table,
    p_person: "person" in who ? who.person : null,
    p_name: "name" in who ? who.name : null,
  })) as Seat & { view: unknown };
  return { seat: { person: answer.person, key: answer.key }, table: open(answer.view) };
}

export const tapDish = async (table: string, { person, key }: Seat, item: string, on: boolean) =>
  open(await call("tap_dish", { p_table: table, p_person: person, p_key: key, p_item: item, p_on: on }));

export const sayPaid = async (table: string, { person, key }: Seat, paise: number) =>
  open(await call("say_paid", { p_table: table, p_person: person, p_key: key, p_paise: paise }));
