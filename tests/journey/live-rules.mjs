/**
 * Checks the rules of a live table against a real database, as a stranger with only the public key.
 *
 *   npm run journey:rules -- <backend url> <publishable key>
 */
const [url = "http://localhost:3001", key = "hpk_v1.local"] = process.argv.slice(2);
let failed = 0;
const check = (name, ok, detail = "") => {
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail).slice(0, 300)}`}`);
};
const send = async (path, body, method = "POST") => {
  const response = await fetch(`${url}/rest/${path}`, {
    method,
    headers: { apikey: key, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });
  const answer = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, answer, message: answer?.message };
};
const rpc = (name, body) => send(`rpc/${name}`, body);

const bill = {
  id: "tiffin", restaurant: "Rules Test", occasion: "", printed: "", charges: [], totalPaise: 30000, friends: [], tipPaise: 0,
  items: ["dosa", "idli", "vada"].map((id) => ({ id, name: id, qty: 1, unitPaise: 10000 })),
};
const payee = { upiId: "billsplit.demo@example", name: "Demo payer" };
const people = [{ id: "you", name: "You", tone: 0 }, { id: "p1", name: "Asha", tone: 1 }];
const open = (more = {}) =>
  rpc("open_table", { p_bill: bill, p_payee: payee, p_tip: 0, p_people: people, p_picks: [["dosa", "you"]], ...more });
const nobody = "00000000-0000-4000-8000-000000000000";

const opened = await open();
check("the payer can open a table", opened.ok, opened);
const { table, key: hostKey } = opened.answer;

// What a stranger cannot do.
for (const name of ["live_tables", "live_people", "live_picks"]) {
  const read = await send(`${name}?select=*`, null, "GET");
  check(`nobody can list ${name}`, !read.ok, read);
}
for (const name of ["live_view", "hold_table", "add_people", "add_picks"]) {
  const inside = await rpc(name, { p_table: table });
  check(`the inner function ${name} is out of reach`, inside.status === 404, inside);
}
check("a made-up link shows nothing", (await rpc("see_table", { p_table: nobody })).answer === null);
check("a view never carries a key", !JSON.stringify(opened.answer.view).match(/key|[0-9a-f]{8}-[0-9a-f]{4}/i), opened.answer.view);

// Sitting down.
const asha = await rpc("join_table", { p_table: table, p_person: "p1", p_name: null });
check("a friend can take a name the payer added", asha.answer?.person === "p1", asha);
check("nobody can take it again", (await rpc("join_table", { p_table: table, p_person: "p1", p_name: null })).message === "taken");
check("nobody can sit down as the payer", (await rpc("join_table", { p_table: table, p_person: "you", p_name: null })).message === "taken");
check("the same name cannot join twice", (await rpc("join_table", { p_table: table, p_person: null, p_name: " ASHA " })).message === "taken");
check("an empty name is refused", (await rpc("join_table", { p_table: table, p_person: null, p_name: "  " })).message === "name");
check("a very long name is refused", (await rpc("join_table", { p_table: table, p_person: null, p_name: "x".repeat(17) })).message === "name");
const ravi = await rpc("join_table", { p_table: table, p_person: null, p_name: "Ravi" });
check("a friend can join with a new name", ravi.answer?.person === "f1", ravi);

// Tapping.
const tap = (who, item, on = true, person = who.answer.person) =>
  rpc("tap_dish", { p_table: table, p_person: person, p_key: who.answer.key, p_item: item, p_on: on });
const tapped = await tap(asha, "idli");
check("a friend can tap a dish", tapped.answer?.picks.some(([item, id]) => item === "idli" && id === "p1"), tapped);
check("tapping it twice counts once", (await tap(asha, "idli")).answer?.picks.filter(([item]) => item === "idli").length === 1);
check("nobody can tap for someone else", (await tap(asha, "vada", true, "f1")).message === "gone");
check("nobody can tap for the payer", (await tap(asha, "dosa", false, "you")).message === "gone");
check("a dish that is not on the bill is ignored", (await tap(asha, "lobster")).answer?.picks.length === 2);
const rush = await Promise.all([tap(asha, "vada"), tap(ravi, "vada"), tap(ravi, "dosa"), tap(ravi, "idli")]);
const after = (await rpc("see_table", { p_table: table })).answer;
check("four taps in the same instant all count", rush.every(({ ok }) => ok) && after.picks.length === 6, after.picks);

// The payer.
const change = (what, by = hostKey) => rpc("host_change", { p_table: table, p_key: by, p_change: what });
check("a friend cannot act as the payer", (await change({ tipPaise: 100 }, asha.answer.key)).message === "not_yours");
const both = await Promise.all([change({ on: [["vada", "you"]], tipPaise: 5000 }), tap(asha, "dosa")]);
const merged = (await rpc("see_table", { p_table: table })).answer;
check("the payer and a friend can tap at once", both.every(({ ok }) => ok) && merged.picks.length === 8 && merged.tipPaise === 5000, merged);
check("a friend can say they paid", (await rpc("say_paid", { p_table: table, p_person: "f1", p_key: ravi.answer.key, p_paise: 9000 })).answer?.people.find(({ id }) => id === "f1").saysPaid === 9000);
check("only the payer can settle", (await change({ settled: { f1: 9000 } })).answer?.people.find(({ id }) => id === "f1").settled === 9000);
check("settling can be undone", (await change({ settled: { f1: null } })).answer?.people.find(({ id }) => id === "f1").settled === null);
const removed = await change({ remove: ["f1", "you"] });
check("taking a friend off takes their taps too, and the payer stays", removed.answer?.people.map(({ id }) => id).join() === "you,p1" && !removed.answer.picks.some(([, id]) => id === "f1"), removed);
check("their phone is told", (await tap(ravi, "dosa")).message === "gone");
const fixed = await change({ bill: { ...bill, items: bill.items.slice(0, 2) } });
check("fixing the bill drops taps on a dish that is gone", !fixed.answer?.picks.some(([item]) => item === "vada"), fixed);

// Limits.
check("a huge bill is refused", (await open({ p_bill: { ...bill, restaurant: "x".repeat(25_000) } })).message === "too_big");
check("a bill with no dishes is refused", (await open({ p_bill: { ...bill, items: [] } })).message === "too_big");
check("a tip below zero is refused", !(await open({ p_tip: -1 })).ok);
const crowd = await Promise.all(Array.from({ length: 14 }, (_, index) => rpc("join_table", { p_table: table, p_person: null, p_name: `Guest ${index}` })));
check("ten people fit, even if everyone joins at once", crowd.filter(({ ok }) => ok).length === 8 && crowd.filter(({ message }) => message === "full").length === 6, crowd.map(({ message }) => message));
const seats = (await rpc("see_table", { p_table: table })).answer.people;
check("each has an id and colour of their own", new Set(seats.map(({ id }) => id)).size === 10 && new Set(seats.map(({ tone }) => tone)).size === 10, seats);

// Closing.
check("a friend cannot close the table", (await rpc("close_table", { p_table: table, p_key: asha.answer.key })).answer === false);
check("the payer can", (await rpc("close_table", { p_table: table, p_key: hostKey })).answer === true);
check("then the bill is gone", (await rpc("see_table", { p_table: table })).answer === null);
check("and taps are refused", (await tap(asha, "dosa")).message === "closed");

if (process.argv.includes("--flood")) {
  const flood = await Promise.all(Array.from({ length: 30 }, () => open()));
  check("nobody can fill the database with tables", flood.some(({ message }) => message === "busy"), flood.map(({ message }) => message));
  await Promise.all(flood.filter(({ ok }) => ok).map(({ answer }) => rpc("close_table", { p_table: answer.table, p_key: answer.key })));
}
console.log(failed === 0 ? "\nEvery rule holds" : `\n${failed} FAILED`);
process.exit(failed === 0 ? 0 : 1);
