/**
 * Walks the whole app in a real, signed out Chrome at phone size and scans each QR from a
 * screenshot, the way a camera would.
 *
 *   npm run journey -- <url> [folder for screenshots] [only these parts, such as photoPath,sharing]
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import jsQR from "jsqr";
import { chromium, devices } from "playwright-core";
import { photoBills, truth } from "../photos/bills.mjs";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const shots = process.argv[3];
const only = process.argv[4];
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
    // The checks below ask for a missing page, and block the reader's files, on purpose.
    if (message.type() === "error" && !/404|ERR_FAILED|reader\//.test(message.text()))
      problems.push(message.text());
  });
  return page;
}

/** Holds back matching files until let go, so a busy test never has to race the page. */
async function hold(page, files) {
  let letGo;
  const free = new Promise((resolve) => (letGo = resolve));
  await page.context().route(files, async (route) => {
    await free;
    await route.continue();
  });
  return letGo;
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
  const card = new URL(await page.locator('meta[property="og:image"]').getAttribute("content"));
  const picture = await page.request.get(base + card.pathname);
  check("a shared link has a preview picture", picture.headers()["content-type"] === "image/jpeg");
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
  const asks = (name) => dish.getByRole("heading", { name: `Who had ${name}?` });
  const unmarked = page.getByRole("region", { name: "The bill" }).getByText("No one yet");
  check(
    "a bill opens by asking who had the first item, with no one marked",
    (await asks("Paneer Tikka").isVisible()) && (await unmarked.count()) === 9,
  );
  await snap(page, "ask");
  await tap(dish.getByRole("button", { name: "Meera" }));
  await dish.getByText("₹340.00 for Meera").waitFor();
  check(
    "a name goes on the item asked about, and only there",
    (await item(/Paneer Tikka.*Meera/).isVisible()) &&
      (await asks("Paneer Tikka").isVisible()) &&
      (await unmarked.count()) === 8,
  );
  await tap(dish.getByRole("button", { name: "Next item" }));
  await tap(dish.getByRole("button", { name: "You" }));
  await tap(dish.getByRole("button", { name: "Farhan" }));
  await dish.getByText("₹230.00 each").waitFor();
  await tap(item(/Sweet Lassi/));
  check("tapping an item on the bill asks about that one", await asks("Sweet Lassi").isVisible());
  await tap(dish.getByRole("button", { name: "Meera" }));
  await tap(dish.getByRole("button", { name: "Farhan" }));
  await snap(page, "split");
  await tap(dish.getByRole("button", { name: "Split the other 6 equally" }));
  await dish.getByRole("heading", { name: "Every item has someone" }).waitFor();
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
  const imran = dish.getByRole("button", { name: "Imran", exact: true });
  await dish.getByRole("button", { name: "Edit names" }).click();
  await dish.getByRole("button", { name: "Add", exact: true }).click();
  await dish.getByText("Type a name first.").waitFor();
  await dish.getByLabel("Friends' names").fill("zoya");
  await page.keyboard.press("Enter");
  await dish.getByText("zoya is already on this bill.").waitFor();
  check("a missing or repeated name is explained", true);
  await snap(page, "name-error");
  await dish.getByLabel("Friends' names").fill("Imran");
  await page.keyboard.press("Enter");
  await imran.waitFor();
  check("a friend can be added", true);

  const papad = bill.getByRole("button", { name: /Masala Papad/ });
  await papad.click();
  assert.equal(await papad.getAttribute("aria-pressed"), "true");
  await imran.click();
  await papad.getByText("Imran").waitFor();
  await imran.click();
  await papad.getByText("No one yet").waitFor();
  check("tapping a name again takes it off", true);
  await imran.click();
  await dish.getByRole("button", { name: "Edit names" }).click();
  await snap(page, "edit-names");
  await dish.getByRole("button", { name: "Remove Imran" }).click();
  await papad.getByText("No one yet").waitFor();
  await dish.getByRole("button", { name: "Put back" }).click();
  await papad.getByText("Imran").waitFor();
  check("removing a friend frees their items, and can be undone", true);
  await dish.getByRole("button", { name: "Remove Imran" }).click();
  await dish.getByLabel("Friends' names").fill("Nadia");
  await dish.getByRole("button", { name: "Done" }).click();
  await dish.getByRole("button", { name: "Nadia", exact: true }).waitFor();
  check("a name still in the box counts when Done is tapped", true);
  await dish.getByRole("button", { name: "Edit names" }).click();
  await dish.getByRole("button", { name: "Remove Nadia" }).click();
  await dish.getByRole("button", { name: "Done" }).click();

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
  await dish.getByRole("button", { name: "Edit names" }).click();
  for (const name of ["Asha", "Kabir"])
    await dish.getByRole("button", { name: `Remove ${name}` }).click();
  await dish.getByRole("button", { name: "Done" }).click();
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
  page.setDefaultTimeout(30_000);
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
  await page.getByRole("link", { name: "BillSplit India" }).click();
  await page.getByRole("link", { name: "Read my bill" }).click();
  await page.getByRole("button", { name: /creased practice bill/ }).click();
  await page.getByRole("button", { name: "Split this bill" }).click();
  await page.getByRole("heading", { name: "Who was at the table?" }).waitFor();
  check("works when the browser blocks storage, photos too", true);
  await page.context().close();
}

const photo = (id) => join(import.meta.dirname, `../photos/${id}.jpg`);
const verdict = (page, text) =>
  page.getByRole("region", { name: "Does it add up" }).getByRole("heading", { name: text }).waitFor();
const readPage = (page) => page.getByRole("region", { name: "What was read" });

/** From a photo to a scanned QR, with a mistake fixed on the way. */
async function photoPath() {
  const page = await open();
  page.setDefaultTimeout(30_000);
  const sent = [];
  page.context().on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http") && url.origin !== new URL(base).origin) sent.push(url.origin);
    // Next asks for its own pages early with GET and HEAD. Neither carries anything from the phone.
    if (!["GET", "HEAD"].includes(request.method()) || request.postDataBuffer() || url.search.length > 40)
      sent.push(`${request.method()} ${url.pathname}${url.search}`);
  });
  await page.goto(base);
  await page.getByRole("link", { name: "Read my bill" }).click();
  await page.getByRole("heading", { name: "Photograph the whole bill" }).waitFor();
  await snap(page, "scan");
  const started = Date.now();
  await page.getByRole("button", { name: /creased practice bill/ }).click();
  await page.getByRole("heading", { name: /Reading your bill|Getting the reader ready/ }).waitFor();
  await snap(page, "reading");
  await verdict(page, "Every line adds up");
  check("the practice photo is read", true, `${((Date.now() - started) / 1000).toFixed(1)}s`);
  await snap(page, "check");

  const read = readPage(page);
  const biryani = read.getByRole("button", { name: /Chicken Biryani/ });
  const amount = read.getByLabel("Amount for the line, in rupees");
  const setBiryani = async (rupees) => {
    await biryani.click();
    await amount.fill(rupees);
    await read.getByRole("button", { name: "Save" }).click();
  };
  await biryani.click();
  await read.getByRole("img", { name: "This line on your photo" }).waitFor();
  check(
    "an open line cannot be lost by splitting too soon",
    await page.getByRole("button", { name: "Split this bill" }).isHidden(),
  );
  await snap(page, "fix-line");
  await amount.fill("a lot");
  await read.getByRole("button", { name: "Save" }).click();
  await read.getByText("Type an amount like 240 or 72.50.").waitFor();
  await read.getByRole("button", { name: "Cancel" }).click();
  check("a line opens beside its strip of the photo, and a bad amount is explained", true);

  await setBiryani("950");
  await verdict(page, "₹100.00 is missing");
  await snap(page, "missing");
  await page.getByRole("button", { name: "Add an item for ₹100.00" }).click();
  await verdict(page, "Every line adds up");
  await read.getByRole("button", { name: /Missed item/ }).click();
  await read.getByRole("button", { name: "Remove" }).click();
  await setBiryani("1150");
  await verdict(page, "₹100.00 too much");
  await page.getByRole("button", { name: "Take ₹100.00 off as a discount" }).click();
  await verdict(page, "Every line adds up");
  await read.getByRole("button", { name: /Discount/ }).click();
  await read.getByRole("button", { name: "Remove" }).click();
  await setBiryani("1050");
  await verdict(page, "Every line adds up");
  check("a bill that does not add up cannot be split until it does", true);

  await page.getByRole("button", { name: "Split this bill" }).click();
  await page.getByRole("heading", { name: "Who was at the table?" }).waitFor();
  await page.waitForTimeout(300);
  check("the bill opens at the top", (await page.evaluate(() => window.scrollY)) === 0);
  await snap(page, "who");
  await page.getByLabel("Friends' names").fill("Zoya, Imran, Tenzin");
  await page.evaluate(() => window.scrollTo(0, 300)); // Safari does this when the box is tapped.
  assert.notEqual(await page.evaluate(() => window.scrollY), 0);
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Who had Chilli Paneer?" }).waitFor();
  check("adding names brings back the first dish", (await page.evaluate(() => window.scrollY)) === 0);
  const bill = page.getByRole("region", { name: "The bill" });
  await bill.getByRole("button", { name: /Kulfi Falooda/ }).click();
  await page.getByRole("button", { name: "You", exact: true }).click();
  await page.getByRole("button", { name: "Split the other 5 equally" }).click();
  await snap(page, "photo-split");
  await page.getByRole("link", { name: "Fix a line on this bill" }).click();
  await read.getByRole("button", { name: /Masala Papad/ }).click();
  await read.getByLabel("Item", { exact: true }).fill("Papad for the table");
  await read.getByRole("button", { name: "Save" }).click();
  await page.getByRole("button", { name: "Split this bill" }).click();
  await bill.getByRole("button", { name: /Papad for the table.*Everyone/ }).waitFor();
  check("fixing a line later keeps who had what", true);
  await page.getByRole("link", { name: "Show QR codes" }).click();
  await page.locator("svg[data-upi]").waitFor();
  await snap(page, "photo-collect");
  await checkShares(page, ["Zoya", "Imran", "Tenzin"], 315300);

  await page.reload();
  await page.locator("svg[data-upi]").waitFor();
  check("the photo bill survives a reload", true);
  await page.goto(base);
  await page.getByRole("link", { name: /SAMPLE SPICE CANTEEN/i }).waitFor();
  check("home keeps the photo bill on top", (await page.locator("main li a").count()) === 4);
  await snap(page, "home-with-photo");
  await page.goto(`${base}/scan`);
  await page.getByText("A new bill replaces your last one.").waitFor();
  check("a bill with money still to collect is not replaced without warning", true);
  check("no photo or data left the device", sent.length === 0, sent.join(", "));
  await page.context().close();
}

/** A discount has to come off everyone's share fairly, all the way to the QR. */
async function discountPhoto() {
  const page = await open();
  page.setDefaultTimeout(30_000);
  await page.goto(`${base}/scan`);
  await page.getByLabel("Choose a photo").setInputFiles(photo("whole-rupees"));
  await page.getByRole("button", { name: "Split this bill" }).click();
  await page.getByLabel("Friends' names").fill("Priya, Arjun");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Everyone", exact: true }).click();
  await page.getByRole("button", { name: /^Split the other/ }).click();
  await page.getByRole("link", { name: "Show QR codes" }).click();
  await page.locator("svg[data-upi]").waitFor();
  const bill = photoBills.find(({ id }) => id === "whole-rupees");
  await checkShares(page, ["Priya", "Arjun"], truth(bill).totalPaise);
  await page.context().close();
}

/** Everything that can go wrong with a photo leads somewhere useful. */
async function photoProblems() {
  const page = await open();
  page.setDefaultTimeout(30_000);
  await page.goto(`${base}/bill/photo/collect`);
  await page.getByRole("heading", { name: "No bill has been read on this device" }).waitFor();
  await page.getByRole("link", { name: "Read my bill" }).click();
  const choose = page.getByLabel("Choose a photo");
  const failure = (name) => page.getByRole("alert").getByRole("heading", { name }).waitFor();
  const picture = (width, height, draw) =>
    page.evaluate(
      async ([w, h, text]) => {
        const canvas = new OffscreenCanvas(w, h);
        const context = canvas.getContext("2d");
        context.fillStyle = "#c8b28c";
        context.fillRect(0, 0, w, h);
        context.fillStyle = "#222";
        context.font = "40px serif";
        text.split("|").forEach((line, i) => context.fillText(line, 60, 120 + i * 70));
        const blob = await canvas.convertToBlob({ type: "image/png" });
        return Array.from(new Uint8Array(await blob.arrayBuffer()));
      },
      [width, height, draw],
    );
  const put = async (bytes, name = "photo.png", mimeType = "image/png") =>
    choose.setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });

  await put(Buffer.from("not a picture"), "bill.jpg", "image/jpeg");
  await failure("This browser could not open that file");
  await snap(page, "not-a-picture");
  await put(await picture(120, 90, ""));
  await failure("That picture is too small to read");
  await put(await picture(1000, 1300, ""));
  await failure("No bill lines were found in that photo");
  await put(await picture(1000, 1300, "The evening was warm and the|road ran on beside the river|until the lamps were lit"));
  await failure("No bill lines were found in that photo");
  check("a broken file, a tiny picture, a blank one and a page of prose are all refused", true);

  await page.getByRole("button", { name: "Type a bill in yourself" }).click();
  await verdict(page, "Add what was ordered");
  await snap(page, "type-it");
  const read = readPage(page);
  await page
    .getByRole("region", { name: "Does it add up" })
    .getByRole("button", { name: "Add an item" })
    .click();
  await read.getByRole("button", { name: "Save" }).click();
  await read.getByText("Type what was ordered.").waitFor();
  await read.getByLabel("Item", { exact: true }).fill("Chai");
  await read.getByLabel("Quantity").fill("4");
  await read.getByLabel("Amount for the line, in rupees").fill("80");
  await read.getByRole("button", { name: "Save" }).click();
  await verdict(page, "What was the total?");
  await page.getByRole("button", { name: "Make the total ₹80.00" }).click();
  await page.getByRole("button", { name: "Split this bill" }).click();
  await page.getByRole("heading", { name: "Your bill" }).waitFor();
  check("a bill can be typed in without any photo", true);
  await page.context().close();
}

/** The reading carries on behind a stopped one. Its result must not pull the payer to a new page. */
async function stoppedReading() {
  const page = await open();
  page.setDefaultTimeout(30_000);
  const letGo = await hold(page, "**/reader/**");
  await page.goto(`${base}/scan`);
  await page.getByLabel("Choose a photo").setInputFiles(photo("columns"));
  await page.getByRole("button", { name: "Stop reading" }).click();
  await page.getByRole("heading", { name: "Photograph the whole bill" }).waitFor();
  letGo();
  await page.waitForTimeout(10_000);
  check("a stopped reading stays stopped", page.url().endsWith("/scan"));
  await page.context().close();
}

/** On a slow phone the page shows before its code arrives. Taps in between must still count. */
async function earlyTaps() {
  const page = await open();
  page.setDefaultTimeout(30_000);
  const code = "**/_next/static/**/*.js*";
  const alive = () =>
    page.evaluate(() =>
      Object.keys(document.querySelector("button")).some((key) => key.startsWith("__react")),
    );
  let letGo = await hold(page, code);
  await page.goto(`${base}/bill/dhaba`, { waitUntil: "commit" });
  const lassi = page.getByRole("button", { name: /Sweet Lassi/ });
  await lassi.click();
  await page.getByRole("button", { name: "Meera", exact: true }).click();
  assert.equal(await alive(), false);
  letGo();
  await lassi.and(page.locator('[aria-pressed="true"]')).getByText("Meera").waitFor();
  assert.equal(await page.getByText("No one yet").count(), 8);
  letGo = await hold(page, code);
  await page.goto(`${base}/scan`, { waitUntil: "commit" });
  await page.getByRole("button", { name: /creased practice bill/ }).click();
  assert.equal(await alive(), false);
  letGo();
  await verdict(page, "Every line adds up");
  check("taps made before the page is ready are kept", true);
  await page.context().close();
}

async function readerBlocked() {
  const page = await open();
  page.setDefaultTimeout(30_000);
  await page.context().route("**/reader/**", (route) => route.abort());
  await page.goto(`${base}/scan`);
  await page.getByLabel("Choose a photo").setInputFiles(photo("columns"));
  await page.getByRole("heading", { name: "The text reader did not load" }).waitFor();
  await snap(page, "no-reader");
  await page.context().unroute("**/reader/**");
  await page.getByRole("button", { name: "Try again" }).click();
  await verdict(page, "Every line adds up");
  check("a failed download is explained, and trying again works", true);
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
    page.setDefaultTimeout(30_000);
    for (const path of ["/", "/scan", "/bill/office", "/bill/office/collect"]) {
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
    await page.goto(`${base}/scan`);
    await page.getByRole("button", { name: /creased practice bill/ }).click();
    await page.getByRole("region", { name: "What was read" }).waitFor({ timeout: 30_000 });
    await page.getByRole("button", { name: /Chicken Biryani/ }).click();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(wide <= 0, `the check screen is ${wide}px too wide at ${width}px`);
    if (width === 1280 || width === 320) await snap(page, `${width}-check`);
    check(`no sideways scroll at ${width}px`, true);
    await page.context().close();
  }
}

console.log(`Testing ${base}`);
const parts = [
  fastPath,
  awkwardPath,
  photoPath,
  discountPhoto,
  photoProblems,
  stoppedReading,
  readerBlocked,
  earlyTaps,
  blockedStorage,
  sharing,
  layout,
].filter((part) => !only || only.split(",").includes(part.name));
// Six at a time. Ten windows reading photos at once can starve each other and time out.
const results = [];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let part = parts.shift(); part; part = parts.shift())
      results.push(...(await Promise.allSettled([part()])));
  }),
);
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
