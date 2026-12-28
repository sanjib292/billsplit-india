/**
 * Walks the whole app in a real, signed out Chrome at phone size and scans each QR from a
 * screenshot, the way a camera would.
 *
 *   npm run journey -- <url> [folder for screenshots]
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import jsQR from "jsqr";
import { chromium, devices } from "playwright-core";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const shots = process.argv[3];
if (shots) mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ channel: "chrome", headless: true });
const problems = [];
let passed = 0;

function check(name, condition, detail = "") {
  assert.ok(condition, `${name} ${detail}`);
  passed += 1;
  console.log(`ok  ${name}${detail ? `: ${detail}` : ""}`);
}

async function open(options = {}) {
  const context = await browser.newContext({ ...devices["Pixel 7"], ...options });
  context.setDefaultTimeout(8000);
  const page = await context.newPage();
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    // The missing page check below asks for a 404 on purpose.
    if (message.type() === "error" && !message.text().includes("404"))
      problems.push(message.text());
  });
  return page;
}

const snap = (page, name, options) =>
  shots &&
  page.screenshot({ path: join(shots, `${name}.jpg`), type: "jpeg", quality: 82, ...options });
const paise = (text) => Math.round(Number(text.replace(/[^0-9.]/g, "")) * 100);

async function scan(page, picture) {
  const png = picture ?? (await page.locator("svg[data-upi]").screenshot());
  const image = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    return { data: Array.from(data), width, height };
  }, png.toString("base64"));
  return jsQR(new Uint8ClampedArray(image.data), image.width, image.height)?.data;
}

/** Scans every friend's QR and checks that the shares make the whole bill. */
async function checkShares(page, friends, expectedTotal) {
  let total = 0;
  for (const name of friends) {
    await page
      .getByRole("group", { name: "Choose a friend" })
      .getByRole("button", { name })
      .click();
    const slip = page.getByRole("region", { name: `${name}'s share` });
    const shown = paise(await slip.locator("p.double-width").first().innerText());
    const link = new URL(await scan(page));
    assert.equal(link.protocol + link.host + link.pathname, "upi:pay");
    assert.equal(link.searchParams.get("pa"), "billsplit.demo@example");
    assert.equal(link.searchParams.get("cu"), "INR");
    assert.equal(paise(link.searchParams.get("am")), shown);
    total += shown;
    check(`${name}'s QR scans to the amount on screen`, true, `am=${link.searchParams.get("am")}`);
  }
  const you = await page
    .getByRole("region", { name: "Ledger" })
    .getByRole("listitem")
    .first()
    .innerText();
  total += paise(you.split("\n").find((line) => line.includes("₹")));
  check("all shares add up to the bill plus tip", total === expectedTotal, `${total / 100}`);
}

async function fastPath() {
  const page = await open();
  const response = await page.goto(base);
  check("home opens with no sign-in", response.status() === 200 && page.url().startsWith(base));
  check("three sample bills", (await page.locator("main li a").count()) === 3);
  await snap(page, "home");

  const started = Date.now();
  let taps = 0;
  const tap = async (target) => {
    taps += 1;
    await target.click();
    await page.waitForTimeout(1200); // About as long as a person takes to find the next thing.
  };
  const item = (name) =>
    page.getByRole("region", { name: "The bill" }).getByRole("button", { name });
  const dish = page.getByRole("region", { name: "People" });

  await tap(page.getByRole("link", { name: /Chaar Chammach Dhaba/ }));
  await tap(item(/Butter Chicken/));
  await tap(dish.getByRole("button", { name: /Meera/ }));
  await tap(item(/Paneer Tikka/));
  await tap(item(/Sweet Lassi/));
  await tap(dish.getByRole("button", { name: /Farhan/ }));
  await tap(item(/Butter Chicken/));
  await tap(item(/Sweet Lassi/));
  await snap(page, "split");
  await tap(dish.getByRole("button", { name: "Split the other 6 equally" }));
  await page.evaluate(() => {
    window.sameVisit = true;
  });
  await tap(dish.getByRole("link", { name: "Show QR codes" }));
  await page.locator("svg[data-upi]").waitFor();
  const seconds = (Date.now() - started) / 1000;
  check(
    "sample bill to QR in under 60 seconds",
    seconds < 60,
    `${taps} taps, ${seconds.toFixed(1)}s with 1.2s pauses`,
  );
  check("pages change without a reload", await page.evaluate(() => window.sameVisit === true));
  await snap(page, "collect");

  await checkShares(page, ["Meera", "Farhan", "Joseph"], 237900);

  for (const [name, next] of [
    ["Meera", "Farhan"],
    ["Farhan", "Joseph"],
    ["Joseph", null],
  ]) {
    await page
      .getByRole("group", { name: "Choose a friend" })
      .getByRole("button", { name })
      .click();
    await page.getByRole("button", { name: `Mark ${name} settled` }).click();
    if (name === "Meera") {
      await page.waitForTimeout(400);
      await snap(page, "settled");
    }
    if (next) await page.getByRole("button", { name: `Next, ${next}` }).waitFor();
  }
  await page.getByRole("heading", { name: /^All settled\. ₹/ }).waitFor();
  check("everyone can be marked settled", true, await page.locator("h1").innerText());
  await page.reload();
  await page.getByRole("heading", { name: /^All settled\. ₹/ }).waitFor();
  check("the ledger survives a reload", true);
  await snap(page, "ledger", { fullPage: true });

  await page.getByRole("link", { name: "Split another bill" }).click();
  await page.getByRole("link", { name: /Chaar Chammach Dhaba.*All settled/ }).waitFor();
  check("home shows the bill as settled", true);
  await page.context().close();
}

async function awkwardPath() {
  const page = await open();
  await page.goto(`${base}/bill/office/collect`);
  await page.getByRole("heading", { name: "9 items have no one on them" }).waitFor();
  check("collecting too early explains itself", true);
  await snap(page, "too-early");
  await page.getByRole("link", { name: "Tap who had what" }).click();

  const dish = page.getByRole("region", { name: "People" });
  const bill = page.getByRole("region", { name: "The bill" });
  await dish.getByRole("button", { name: "Add friend" }).click();
  await dish.getByRole("button", { name: "Add", exact: true }).click();
  await dish.getByText("Type a name first.").waitFor();
  await dish.getByLabel("Friend's name").fill("zoya");
  await page.keyboard.press("Enter");
  await dish.getByText("zoya is already on this bill.").waitFor();
  check("a missing or repeated name is explained", true);
  await snap(page, "name-error");
  await dish.getByLabel("Friend's name").fill("Imran");
  await page.keyboard.press("Enter");
  await dish.getByRole("heading", { name: "Tap what Imran had" }).waitFor();
  check("a friend can be added", true);

  const papad = bill.getByRole("button", { name: /Masala Papad/ });
  await papad.click();
  assert.equal(await papad.getAttribute("aria-pressed"), "true");
  await dish.getByRole("button", { name: "Remove Imran" }).click();
  await papad.getByText("No one yet").waitFor();
  await dish.getByRole("button", { name: "Put back" }).click();
  await papad.getByText("Imran").waitFor();
  check("removing a friend frees their items, and can be undone", true);
  await dish.getByRole("button", { name: /Imran/ }).first().click();
  await dish.getByRole("button", { name: "Remove Imran" }).click();

  const tip = bill.getByLabel("Tip in rupees");
  await tip.fill("lots");
  await bill.getByText("Type an amount like 50 or 72.50.").waitFor();
  check("a tip that is not a number is explained", true);
  await tip.fill("72.50");
  await bill.getByText("₹3,427.50").waitFor();
  check("a typed tip changes the total", true);

  await dish.getByRole("button", { name: "Split everything equally" }).click();
  await dish.getByRole("link", { name: "Show QR codes" }).click();
  await page.locator("svg[data-upi]").waitFor();
  await checkShares(page, ["Priya", "Arjun", "Zoya", "Gurpreet", "Tenzin"], 342750);

  const upi = page.getByLabel("Your UPI ID");
  await upi.fill("someone@mail.example");
  await page.getByText("That looks like an email address.").waitFor();
  assert.equal(await page.locator("svg[data-upi]").count(), 0);
  await page.getByRole("button", { name: "Fix UPI ID" }).click();
  assert.equal(await upi.evaluate((element) => element === document.activeElement), true);
  await snap(page, "upi-error");
  check("a bad UPI ID hides the QR and says how to fix it", true);
  await upi.fill("another.demo@example");
  const link = new URL(await scan(page));
  check("a new UPI ID goes into the QR", link.searchParams.get("pa") === "another.demo@example");

  await page
    .getByRole("group", { name: "Choose a friend" })
    .getByRole("button", { name: "Priya" })
    .click();
  await page.getByRole("button", { name: "Mark Priya settled" }).click();
  await page.getByRole("link", { name: "The bill" }).click();
  await bill.getByRole("button", { name: "₹200" }).click();
  await dish.getByRole("link", { name: "Show QR codes" }).click();
  await page.getByText(/when settled/).waitFor();
  check("changing the bill reopens a settled share", true);

  await page.goto(`${base}/bill/tiffin`);
  for (const name of ["Asha", "Kabir"]) {
    await dish
      .getByRole("button", { name: new RegExp(name) })
      .first()
      .click();
    await dish.getByRole("button", { name: `Remove ${name}` }).click();
  }
  await dish.getByRole("button", { name: "Split everything equally" }).click();
  await dish.getByRole("link", { name: "Show QR codes" }).click();
  await page.getByRole("heading", { name: "It is only you on this bill" }).waitFor();
  check(
    "a table of one is not a dead end",
    await page.getByRole("link", { name: "Add friends to the bill" }).isVisible(),
  );

  await page.evaluate(() => localStorage.setItem("billsplit:v1:bill:tiffin", "{broken"));
  await page.goto(`${base}/bill/tiffin`);
  await dish.getByRole("button", { name: /Asha/ }).waitFor();
  check("damaged saved data starts fresh", true);

  await page.goto(`${base}/bill/nope`);
  await page.getByRole("link", { name: "See all bills" }).waitFor();
  check("an unknown address gives a way back", true);
  await page.context().close();
}

async function blockedStorage() {
  const page = await open();
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Blocked", "SecurityError");
      },
    });
  });
  await page.goto(`${base}/bill/tiffin`);
  await page.getByRole("button", { name: "Split everything equally" }).click();
  await page.getByRole("link", { name: "Show QR codes" }).click();
  await page.locator("svg[data-upi]").waitFor();
  check("works when the browser blocks storage", true);
  await page.context().close();
}

async function sharing() {
  const page = await open({ permissions: ["clipboard-read", "clipboard-write"] });
  await page.addInitScript(() => {
    navigator.canShare = () => false;
  });
  await page.goto(`${base}/bill/tiffin`);
  await page.getByRole("button", { name: "Split everything equally" }).click();
  await page.getByRole("link", { name: "Show QR codes" }).click();
  const link = await page.locator("svg[data-upi]").getAttribute("data-upi");

  const saving = page.waitForEvent("download");
  await page.getByRole("button", { name: "Share QR" }).click();
  const download = await saving;
  const picture = readFileSync(await download.path());
  if (shots) await download.saveAs(join(shots, "shared-qr.png"));
  await page.getByText("QR picture saved to your downloads.").waitFor();
  check("the shared picture scans to the same link", (await scan(page, picture)) === link);

  await page.getByRole("button", { name: "Copy UPI link" }).click();
  await page.getByText("UPI link copied.").waitFor();
  check(
    "the copied link matches",
    (await page.evaluate(() => navigator.clipboard.readText())) === link,
  );

  await page.getByRole("button", { name: "Mark Asha settled" }).click();
  await page.getByRole("button", { name: "Undo, Asha has not paid" }).click();
  await page.getByRole("button", { name: "Mark Asha settled" }).waitFor();
  check("settling by mistake can be undone", true);
  await page.context().close();
}

async function layout() {
  const sizes = [
    [320, 640],
    [375, 812],
    [768, 1024],
    [1280, 800],
  ];
  for (const [width, height] of sizes) {
    const page = await open({ viewport: { width, height }, isMobile: width < 700 });
    for (const path of ["/", "/bill/office", "/bill/office/collect"]) {
      await page.goto(base + path);
      if (path.endsWith("collect")) {
        await page.getByRole("button", { name: "Split everything equally" }).click();
        await page.locator("svg[data-upi]").waitFor();
      }
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      assert.ok(overflow <= 0, `${path} is ${overflow}px too wide at ${width}px`);
      if (width === 1280 || width === 320) await snap(page, `${width}${path.replaceAll("/", "-")}`);
    }
    check(`no sideways scroll at ${width}px`, true);
    await page.context().close();
  }
}

console.log(`Testing ${base}`);
const results = await Promise.allSettled([
  fastPath(),
  awkwardPath(),
  blockedStorage(),
  sharing(),
  layout(),
]);
await browser.close();
const failures = results
  .filter((result) => result.status === "rejected")
  .map((result) => result.reason);
failures.forEach((failure) => console.error(`FAIL ${failure.message}`));
if (problems.length > 0) console.error(`Browser errors:\n${[...new Set(problems)].join("\n")}`);
console.log(
  `${passed} checks passed, ${failures.length} failed, ${problems.length} browser errors`,
);
process.exit(failures.length + problems.length > 0 ? 1 : 0);
