/**
 * Puts every test photo through the real app in Chrome at phone size, and compares what the check
 * screen shows with what is really on the bill.
 *
 *   npm run journey:photos -- <url> [folder for screenshots] [only this photo set]
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "playwright-core";
import { photoBills, truth } from "../photos/bills.mjs";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const shots = process.argv[3];
const only = process.argv[4];
if (shots) mkdirSync(shots, { recursive: true });

const bills = photoBills.filter((bill) => !only || (bill.set ?? "practice") === only);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const paise = (text) => {
  const amount = Math.round(Number(text.replace(/[^0-9.]/g, "")) * 100);
  return /[-\u2212]/.test(text) ? -amount : amount;
};

async function readOne(page, bill) {
  await page.goto(`${base}/scan`);
  const started = Date.now();
  await page
    .getByLabel("Choose a photo")
    .setInputFiles(join(import.meta.dirname, `../photos/${bill.id}.jpg`));
  const checked = page.getByRole("region", { name: "What was read" });
  const failed = page.getByRole("alert").getByRole("heading");
  await checked.or(failed).first().waitFor();
  const seconds = (Date.now() - started) / 1000;
  if (shots) {
    await page.screenshot({ path: join(shots, `photo-${bill.id}.jpg`), type: "jpeg", quality: 80 });
  }
  if (await failed.count()) return { seconds, failed: await failed.innerText() };
  const row = async (line) => {
    const [name, amount] = await line.locator("button").first().locator(":scope > span").allInnerTexts();
    const qty = /\sx(\d+)$/.exec(name);
    return {
      name: qty ? name.slice(0, qty.index).trim() : name.trim(),
      qty: qty ? Number(qty[1]) : 1,
      paise: paise(amount),
    };
  };
  const list = async (name) =>
    Promise.all((await checked.getByRole("list", { name }).getByRole("listitem").all()).map(row));
  const total = await checked.getByRole("button", { name: /Total on the bill/ }).innerText();
  return {
    seconds,
    restaurant: await checked.getByLabel("Restaurant name").inputValue(),
    items: await list("Items"),
    charges: (await list("Charges")).map((charge) => charge.paise),
    totalPaise: total.includes("Not set") ? null : paise(total.split("\n").at(-1)),
    verdict: await page.getByRole("region", { name: "Does it add up" }).getByRole("heading").innerText(),
  };
}

/** Compares one reading with the truth and says exactly what was wrong. */
function compare(bill, got) {
  const want = truth(bill);
  const wrong = [];
  let amounts = 0;
  let names = 0;
  for (const item of want.items) {
    const match = got.items?.find(
      (read) => read.paise === item.paise && read.qty === item.qty && !read.used,
    );
    if (!match) {
      wrong.push(`${item.name} x${item.qty} ${item.paise / 100}`);
      continue;
    }
    match.used = true;
    amounts += 1;
    if (match.name === item.name) names += 1;
    else wrong.push(`"${item.name}" was read as "${match.name}"`);
  }
  for (const read of got.items ?? []) {
    if (!read.used) wrong.push(`read but not on the bill: ${read.name} x${read.qty} ${read.paise / 100}`);
  }
  const money =
    amounts === want.items.length &&
    got.items.length === want.items.length &&
    got.totalPaise === want.totalPaise &&
    JSON.stringify(got.charges) === JSON.stringify(want.charges);
  if (got.items && got.totalPaise !== want.totalPaise) wrong.push(`total ${got.totalPaise / 100}`);
  if (got.charges && JSON.stringify(got.charges) !== JSON.stringify(want.charges))
    wrong.push(`charges ${got.charges.map((value) => value / 100).join(", ")}`);
  return { items: want.items.length, amounts, names, money, wrong };
}

const elsewhere = new Set();

const results = [];
const queue = [...bills];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    // One saved bill per browser profile, so each worker gets its own.
    const own = await browser.newContext({ ...devices["Pixel 7"] });
    own.setDefaultTimeout(40_000);
    own.on("request", (request) => {
      const url = new URL(request.url());
      if (url.protocol.startsWith("http") && url.origin !== new URL(base).origin)
        elsewhere.add(url.origin);
    });
    const page = await own.newPage();
    for (let bill = queue.shift(); bill; bill = queue.shift()) {
      const got = await readOne(page, bill);
      results.push({ bill, got, ...compare(bill, got) });
    }
  }),
);
await browser.close();

const add = (key) => results.reduce((total, result) => total + result[key], 0);
for (const { bill, got, wrong, money } of results.sort((a, b) => bills.indexOf(a.bill) - bills.indexOf(b.bill))) {
  console.log(`${money ? "ok  " : "MISS"} ${bill.id}: ${bill.layout}`);
  console.log(`       ${got.seconds.toFixed(1)}s, the app said "${got.failed ?? got.verdict}"`);
  for (const line of wrong) console.log(`       wrong: ${line}`);
}
console.log(
  `\n${results.filter((result) => result.money).length} of ${results.length} bills with every amount right` +
    `\n${add("amounts")} of ${add("items")} item lines with the right quantity and amount` +
    `\n${add("names")} of ${add("items")} item names exactly right` +
    `\nRequests to any other site: ${elsewhere.size === 0 ? "none" : [...elsewhere].join(", ")}`,
);
