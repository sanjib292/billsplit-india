/**
 * Puts photos of real restaurant bills through the real app, and compares the prices on the check
 * screen with the ones people wrote down. The photos are not ours, so they are fetched, not kept.
 *
 *   npm run journey:real -- <url>
 *
 * The bills are from CORD v2 by Clova AI (Park et al., 2019), licensed CC BY 4.0:
 * https://huggingface.co/datasets/naver-clova-ix/cord-v2. They are Indonesian, and the shop's name
 * and address are blurred for privacy, so they are harder to read than a bill on your own table.
 */
import { chromium } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const COUNT = 24;
const list = (value) => (value == null ? [] : Array.isArray(value) ? value : [value]);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchRows(offset) {
  const query = new URLSearchParams({ dataset: "naver-clova-ix/cord-v2", config: "default", split: "test", offset, length: 50 });
  for (let tries = 0; tries < 6; tries += 1) {
    const { rows } = await (await fetch(`https://datasets-server.huggingface.co/rows?${query}`)).json();
    if (rows) return rows;
    await wait(2000);
  }
  throw new Error("The photo collection did not answer. Try again in a minute.");
}

// The rule was set before the first result: the first bills with two dishes or more, and a price
// in thousands on every dish.
const bills = [...(await fetchRows(0)), ...(await fetchRows(50))]
  .map(({ row_idx: id, row }) => {
    const menu = list(JSON.parse(row.ground_truth).gt_parse.menu);
    return { id, photo: row.image.src, prices: menu.map((dish) => list(dish?.price)[0] ?? "") };
  })
  .filter(({ prices }) => prices.length >= 2 && prices.every((price) => /^\d{1,3}(,\d{3})+$/.test(price)))
  .slice(0, COUNT)
  .map((bill) => ({ ...bill, prices: bill.prices.map((price) => Number(price.replaceAll(",", ""))) }));

const browser = await chromium.launch({ channel: "chrome", headless: true });
const results = [];

async function readOne({ id, photo, prices }) {
  const buffer = Buffer.from(await (await fetch(photo)).arrayBuffer());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(`${base}/scan`);
  await page.getByLabel("Choose a photo").setInputFiles({ name: "bill.jpg", mimeType: "image/jpeg", buffer });
  const refused = page.getByText("No bill lines were found");
  await Promise.race([page.waitForURL("**/check", { timeout: 90_000 }), refused.waitFor({ timeout: 90_000 })]);
  let read = [];
  let addsUp = false;
  if (!(await refused.isVisible())) {
    await page.getByRole("button", { name: "Add an item" }).first().waitFor();
    const text = await page.locator("main").innerText();
    read = (text.split("Add an item")[0].match(/\d[\d,]*\.\d\d/g) ?? []).map((price) => Number(price.replaceAll(",", "")));
    addsUp = text.includes("Every line adds up");
  }
  await page.close();
  const left = [...read];
  const right = prices.filter((price) => left.includes(price) && left.splice(left.indexOf(price), 1)).length;
  const whole = right === prices.length && left.length === 0;
  results.push({ id, right, of: prices.length, whole, refused: read.length === 0, silent: addsUp && !whole });
}

const queue = [...bills];
await Promise.all(
  [1, 2, 3, 4].map(async () => {
    while (queue.length > 0) await readOne(queue.shift());
  }),
);
await browser.close();

for (const { id, right, of, whole, refused, silent } of results.sort((a, b) => a.id - b.id)) {
  const note = refused ? "refused, asks for a better photo" : silent ? "WRONG, BUT SAID IT ADDS UP" : whole ? "" : "the payer has lines to fix";
  console.log(`${whole ? "ok  " : "miss"} bill ${id}: ${right} of ${of} dish prices${note && `, ${note}`}`);
}
const count = (test) => results.filter(test).length;
const sum = (pick) => results.reduce((total, result) => total + pick(result), 0);
console.log(`
${sum(({ right }) => right)} of ${sum(({ of }) => of)} dish prices right
${count(({ whole }) => whole)} of ${results.length} bills with every dish price right and nothing extra
${count(({ refused }) => refused)} refused
${count(({ silent }) => silent)} wrong while the app said every line adds up`);
