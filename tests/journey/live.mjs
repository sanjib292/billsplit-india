/**
 * Runs a live table in Chrome with several phones at once: the payer, and friends who scan the code.
 * Each part has a table of its own, so they run side by side.
 *
 *   npm run journey:live -- <url> [folder for screenshots]
 */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, devices } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const iphone = devices["iPhone 13"];
const results = [];
const check = (name, ok, detail) => results.push({ name, ok: Boolean(ok), detail });
/** The free plan checks for news every 3 seconds, so everything should show well within this. */
const SOON = { timeout: 12_000 };

async function phone() {
  const context = await browser.newContext(iphone);
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (error) => check("no errors on any phone", false, error.message));
  return page;
}
const shot = (page, name) => shots && page.screenshot({ path: join(shots, `${name}.png`) });
const button = (page, name) => page.getByRole("button", { name });
const sees = (page, text) => page.getByText(text).first().waitFor(SOON).then(() => true, () => false);
const amount = async (page) =>
  Math.round(Number((await page.locator(".double-width").last().innerText()).replace(/[^0-9.]/g, "")) * 100);

async function openTable(bill, upiId) {
  const host = await phone();
  await host.goto(`${base}/bill/${bill}`);
  await button(host, "Let friends tap their own").click();
  if (upiId) {
    await host.getByLabel("Your UPI ID").fill(upiId);
    await host.getByLabel("Name your friends will see").fill("Meera");
  }
  await button(host, "Show the code").click();
  const link = await host.locator("[data-link]").getAttribute("data-link", { timeout: 30_000 });
  return { host, link };
}
async function join_(link, name, isListed) {
  const page = await phone();
  await page.goto(link);
  if (isListed) await button(page, name).click();
  else {
    await page.getByLabel("Your name").fill(name);
    await button(page, "Join").click();
  }
  await page.getByText(`What did you have, ${name}?`).waitFor();
  return page;
}

async function wholeEvening() {
  const { host, link } = await openTable("tiffin", "meera.test@example");
  await shot(host, "live-1-code");
  const [asha, ravi] = await Promise.all([join_(link, "Asha", true), join_(link, "Ravi", false)]);
  check("the payer sees friends arrive", (await sees(host, "are here")) && (await button(host, "Back to the bill").isVisible()));
  await button(host, "Back to the bill").click();
  check("and how many are tapping", await sees(host, "2 friends are tapping too"));

  await Promise.all([button(asha, /Masala Dosa/).click(), button(ravi, /Masala Dosa/).click()]);
  await Promise.all([button(asha, /Filter Coffee/).click(), button(ravi, /Podi Idli/).click()]);
  check("a friend sees what the other tapped", await asha.getByRole("button", { name: /Masala Dosa.*Ravi/ }).waitFor(SOON).then(() => true, () => false));
  check("the payer sees both", await host.getByRole("button", { name: /Masala Dosa.*Asha.*Ravi/ }).waitFor(SOON).then(() => true, () => false));
  check("no friend can pay while a dish has no one", (await sees(asha, "2 dishes still have no one")) && !(await asha.getByRole("link", { name: "Pay Meera" }).isVisible()));
  await shot(asha, "live-2-friend");
  await shot(host, "live-3-payer");

  // The payer takes the last two dishes, on their own screen as before.
  for (const dish of ["Medu Vada", "Rava Kesari"]) {
    await button(host, new RegExp(dish)).click();
    await host.getByRole("group", { name: `Who had ${dish}?` }).getByRole("button", { name: "You" }).click();
  }
  const pay = asha.getByRole("link", { name: "Pay Meera" });
  check("then the pay button appears", await pay.waitFor(SOON).then(() => true, () => false));
  await ravi.getByRole("link", { name: "Pay Meera" }).waitFor(SOON);
  await shot(asha, "live-4-pay");
  const upi = new URL((await pay.getAttribute("href")).replace("upi://pay", "https://pay.example/"));
  const [ashaOwes, raviOwes] = [await amount(asha), await amount(ravi)];
  check("it asks for the exact share", Math.round(Number(upi.searchParams.get("am")) * 100) === ashaOwes, `${upi} ${ashaOwes}`);
  check("to the payer's UPI ID", upi.searchParams.get("pa") === "meera.test@example");

  await host.getByRole("link", { name: "Show QR codes" }).click();
  const ledger = host.getByRole("region", { name: "Ledger" });
  await ledger.getByRole("listitem").first().waitFor();
  const lines = await ledger.getByRole("listitem").allInnerTexts();
  const paise = Object.fromEntries(lines.map((line) => [line.split("\n")[0], Math.round(Number(/₹([\d,.]+)/.exec(line)[1].replace(/,/g, "")) * 100)]));
  check("both phones show the same amounts", paise.Asha === ashaOwes && paise.Ravi === raviOwes, { paise, ashaOwes, raviOwes });
  check("everything adds up to the bill, to the paisa", Object.values(paise).reduce((a, b) => a + b, 0) === 66700, paise);

  await asha.evaluate(() => document.addEventListener("click", (event) => event.target.closest("a[href^=upi]") && event.preventDefault()));
  await pay.click();
  await button(asha, "I have paid").click();
  check("the payer hears that a friend paid", await ledger.getByText("says it is paid").waitFor(SOON).then(() => true, () => false));
  await shot(host, "live-5-ledger");
  await ledger.getByRole("button", { name: /^Mark settled.*Asha/ }).click();
  check("and the friend sees it settled", await sees(asha, "Settled. Meera has your money."));
  await shot(asha, "live-6-settled");

  // The payer moves a dish after Asha has paid. She must not be asked for the whole amount again.
  await host.getByRole("link", { name: "The bill" }).click();
  await button(host, /Rava Kesari/).click();
  const kesari = host.getByRole("group", { name: "Who had Rava Kesari?" });
  await kesari.getByRole("button", { name: "Asha" }).click();
  check("a friend who paid is not asked for it all again", (await sees(asha, "before the bill changed")) && !(await pay.isVisible()));
  await kesari.getByRole("button", { name: "Asha" }).click();

  await asha.reload();
  check("a friend's place survives a reload", await sees(asha, "Settled. Meera has your money."));
  await host.goto(`${base}/bill/tiffin`);
  await button(host, "2 friends are tapping too").click();
  await host.context().setOffline(true);
  await button(host, "Close the table for everyone").click();
  check("closing with no signal does not pretend to work", (await sees(host, "No answer from the table")) && (await host.locator("[data-link]").isVisible()));
  await host.context().setOffline(false);
  await button(host, "Close the table for everyone").click();
  check("closing the table closes it for friends", (await sees(ravi, "This table is closed")) && (await sees(asha, "This table is closed")));
  check("the payer keeps the whole bill", await host.getByRole("button", { name: /Masala Dosa.*Asha.*Ravi/ }).isVisible());
  check("and can open a new table", await button(host, "Let friends tap their own").isVisible());
}

async function badSignal() {
  const { host, link } = await openTable("dhaba");
  await button(host, "Back to the bill").click();
  const friend = await join_(link, "Zoya", false);
  const [first, second] = await friend.locator("ul button").all();
  await friend.context().setOffline(true);
  await first.click();
  await second.click();
  check("with no signal, taps still show at once", (await first.getAttribute("aria-pressed")) === "true" && (await second.getAttribute("aria-pressed")) === "true");
  check("and the friend is told", await sees(friend, "No signal. Your taps are kept"));
  await friend.context().setOffline(false);
  check("they are sent when the signal is back", await host.locator("ul button", { hasText: "Zoya" }).nth(1).waitFor(SOON).then(() => true, () => false));

  // The payer loses signal, and a friend taps meanwhile. Neither may be lost.
  await host.context().setOffline(true);
  const third = await friend.locator("ul button").nth(2);
  const dish = (await third.innerText()).split("\n")[0].replace(/ x\d+$/, "");
  await host.locator("ul button").nth(2).click();
  await host.getByRole("group", { name: `Who had ${dish}?` }).getByRole("button", { name: "You" }).click();
  await third.click();
  await friend.waitForTimeout(1500);
  await host.context().setOffline(false);
  check("taps made apart all count in the end", await friend.locator("ul button").nth(2).getByText("Zoya").waitFor(SOON).then(() => friend.locator("ul button").nth(2).getByText("Your friend").waitFor(SOON)).then(() => true, () => false));
  check("on the payer's phone too", await host.locator("ul button").nth(2).getByText("Zoya").waitFor(SOON).then(() => host.locator("ul button").nth(2).getByText("You").waitFor(SOON)).then(() => true, () => false));

  await button(host, "Edit names").click();
  await button(host, "Remove Zoya").click();
  check("a friend taken off is told, and can join again", (await sees(friend, "You were taken off this bill")) && (await friend.getByLabel("Your name").isVisible()));
  await friend.getByLabel("Your name").fill("Zoya");
  await button(friend, "Join").click();
  check("joining again starts clean", await sees(friend, "What did you have, Zoya?"));
}

async function smallThings() {
  const { host, link } = await openTable("office");
  const friend = await phone();
  await friend.goto(link);
  await friend.getByText("Which one are you?").waitFor();
  await button(friend, "Join").click();
  check("an empty name gets a plain answer", await sees(friend, "Type your name first."));
  const listed = (await friend.locator("section button[aria-pressed]").first().innerText()).trim();
  await friend.getByLabel("Your name").fill(listed.toLowerCase());
  await button(friend, "Join").click();
  check("a name that is taken does too", await sees(friend, "Someone already has that name"));
  await friend.route("**/rest/rpc/join_table", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await friend.locator("section button[aria-pressed]").first().click();
  check("joining on a slow signal shows that it is working", await sees(friend, "Joining the table"));
  await friend.locator("ul button").first().click();
  await button(host, "Back to the bill").click();
  await button(host, /^Split the other \d+ equally$/).click(SOON);
  check("a demo table asks nobody for money", (await sees(friend, "there is nothing real to pay")) && (await friend.locator("a[href^=upi]").count()) === 0);

  // Resting: a page that is not on screen asks for nothing, so the free database can sleep.
  let asked = 0;
  friend.on("request", (request) => request.url().includes("/rest/") && (asked += 1));
  await friend.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await friend.waitForTimeout(500);
  asked = 0;
  await friend.waitForTimeout(7000);
  check("a phone put away stops asking the database", asked === 0, asked);

  const lost = await phone();
  await lost.goto(`${base}/table`);
  check("a link with no table explains itself", await sees(lost, "This link is not complete"));
  await lost.goto(`${base}/table#00000000-0000-4000-8000-000000000000`);
  check("so does a table that is gone", await sees(lost, "This table is closed"));
  const secret = new URL(link).hash.slice(1);
  const seen = [];
  const other = await phone();
  other.on("request", (request) => !request.url().includes("/rest/") && seen.push(request.url()));
  await other.goto(link);
  await other.getByText("Which one are you?").or(other.getByLabel("Your name")).first().waitFor();
  check("the table's id is never sent to the web server", seen.length > 0 && seen.every((url) => new URL(url).pathname.indexOf(secret) < 0 && !new URL(url).search.includes(secret)));
}

/** All photo bills share one place on the phone, so a new one must not reach the last one's friends. */
async function nextBill() {
  const draft = (scanId, restaurant) => ({
    scanId, restaurant, printed: "", charges: [], totalPaise: 30000,
    items: [{ id: "i1", name: "Thali", qty: 1, paise: 30000, doubt: null, box: null }],
  });
  const host = await phone();
  const save = (name, value) =>
    host.evaluate(([key, text]) => localStorage.setItem(key, text), [`billsplit:v1:photo:${name}`, JSON.stringify(value)]);
  await host.goto(`${base}/scan`);
  await save("checked", draft("first", "First Dinner"));
  await host.goto(`${base}/bill/photo`);
  await host.keyboard.press("Escape");
  await button(host, "Let friends tap their own").click();
  await button(host, "Show the code").click();
  const link = await host.locator("[data-link]").getAttribute("data-link", { timeout: 30_000 });
  const friend = await join_(link, "Zoya", false);
  await save("checking", draft("second", "Second Dinner"));
  await host.goto(`${base}/bill/photo/check`);
  await button(host, "Split this bill").click();
  await host.getByRole("heading", { name: "Second Dinner" }).waitFor();
  check("a new bill starts with no table", await sees(host, "Let friends tap their own"));
  await friend.waitForTimeout(7000);
  check("and the last table's friends never see it", (await friend.getByRole("heading", { name: "First Dinner" }).isVisible()) && !(await friend.getByText("Second Dinner").isVisible()));
}

await Promise.all(
  Object.entries({ wholeEvening, badSignal, smallThings, nextBill }).map(([name, run]) =>
    run().catch((error) => check(`${name} finishes`, false, error.message.split("\n").slice(0, 4).join(" "))),
  ),
);
await browser.close();
for (const { name, ok, detail } of results) console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail) ?? ""}`}`);
const passed = results.filter(({ ok }) => ok).length;
console.log(`\n${passed} of ${results.length} live table checks passed`);
process.exit(passed === results.length ? 0 : 1);
