/**
 * Draws the test bills as phone photos: a printed slip on a table, tilted, leaning away, shadowed,
 * creased, dim or out of focus. They are drawings made by Chrome, not photos from a camera.
 *
 *   node tests/photos/make.mjs [only this photo set]
 */
import { join } from "node:path";
import { chromium } from "playwright-core";
import { photoBills } from "./bills.mjs";

const browser = await chromium.launch({ channel: "chrome", headless: true });
const WIDTH = 38;

const only = process.argv[2];

const amount = (bill, value) =>
  (value < 0 ? "-" : "") +
  (bill.sign ?? "") +
  (bill.whole
    ? String(Math.abs(value))
    : Math.abs(value).toLocaleString("en-IN", { minimumFractionDigits: 2 })) +
  (bill.dash ?? "");
const ends = (left, right) => left + right.padStart(Math.max(1, WIDTH - left.length));
const rule = "-".repeat(WIDTH);

function wrap(name, width) {
  const rows = [""];
  for (const word of name.split(" ")) {
    const next = `${rows.at(-1)} ${word}`.trim();
    if (next.length <= width) rows[rows.length - 1] = next;
    else rows.push(word);
  }
  return rows;
}

function print(bill) {
  const rows = [];
  if (bill.style === "under") {
    // The dish on one line, and "2 x 120.00" with the amount on the next.
    rows.push(rule);
    for (const { name, qty, rate, amount: total } of bill.items)
      rows.push(name, ends(`   ${qty} x ${amount(bill, rate)}`, amount(bill, total)));
  } else if (bill.style === "plain") {
    // No headings at all.
    rows.push(rule);
    for (const { name, qty, amount: total } of bill.items)
      rows.push(ends(`${name}${qty > 1 ? ` x${qty}` : ""}`, amount(bill, total)));
  } else if (bill.style === "times") {
    // "2 x Masala Dosa" with the amount, as many billing apps print it. No headings.
    rows.push(rule);
    for (const { name, qty, amount: total } of bill.items) {
      const [first, ...rest] = wrap(`${qty} x ${name}`, 24);
      rows.push(ends(first, amount(bill, total)), ...rest);
    }
  } else if (bill.quantityFirst) {
    rows.push(ends("Qty Item", "Amount"), rule);
    for (const { name, qty, amount: total } of bill.items)
      rows.push(ends(`${String(qty).padStart(2)}  ${name}`, amount(bill, total)));
  } else {
    const width = bill.numbered ? 15 : 17;
    const pad = bill.numbered ? "   " : "";
    const cells = (name, qty, rate, total) =>
      name.padEnd(width) + qty.padStart(3) + rate.padStart(8) + total.padStart(WIDTH - 11 - width - pad.length);
    rows.push((bill.numbered ? "Sr " : "") + cells("Item", "Qty", "Rate", "Amt"), rule);
    bill.items.forEach(({ name, qty, rate, amount: total }, index) => {
      if (bill.sections?.[index]) rows.push(bill.sections[index]);
      const [first, ...rest] = wrap(name, width);
      const start = bill.numbered ? `${index + 1}`.padEnd(3) : "";
      rows.push(start + cells(first, String(qty), amount(bill, rate), amount(bill, total)));
      rest.forEach((part) => rows.push(pad + part));
    });
  }
  rows.push(rule);
  for (const [label, value] of bill.charges) rows.push(ends(label, amount(bill, value)));
  rows.push(rule);
  return rows.join("\n");
}

const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 });
for (const bill of photoBills.filter(({ set }) => !only || (set ?? "practice") === only)) {
  const { font, tilt, lean = 0, shadow, crease, dim, far, blur = 0.35 } = bill.photo;
  const { shade = 0.56, ink = "#2b2a2e", table, light, turn = 0 } = bill.photo;
  const { paper = "#f4f2ec", glare, size = far ? 21 : 28 } = bill.photo;
  const grey = (part) => `rgb(${Math.round(255 * part)} ${Math.round(250 * part)} ${Math.round(245 * part)})`;
  const center = (text) => `<div class="mid">${text}</div>`;
  await page.setContent(`<!doctype html><style>
    body { margin: 0; }
    .table { height: 1200px; overflow: hidden; position: relative; display: grid; place-items: center; isolation: isolate;
      background: ${table ?? "repeating-linear-gradient(92deg, #6d4a30 0 38px, #7a5437 38px 41px, #644228 41px 90px)"}; perspective: 1400px; }
    .slip { width: 38ch; padding: 34px 26px; font: 500 ${size}px/1.42 "${font}"; color: ${ink}; background: ${paper};
      white-space: pre; transform: rotateX(${lean}deg) rotate(${tilt}deg); box-shadow: 6px 14px 30px #0008;
      filter: blur(${blur}px) ${crease ? "url(#crease)" : ""}; }
    .mid { text-align: center; } .big { font-weight: 700; font-size: 1.15em; }
    .light { position: absolute; inset: 0; mix-blend-mode: multiply; background: ${
      shadow
        ? `linear-gradient(118deg, #fff 38%, ${grey(shade)} 52%, ${grey(shade * 1.1)} 78%, #fff 92%)`
        : (light ?? "radial-gradient(circle at 40% 30%, #fff, #cfc9c2)")
    }; }
    .dim { position: absolute; inset: 0; background: ${dim ? "#1b130bb0" : "transparent"}; opacity: .55; }
    .glare { position: absolute; inset: 0; background: ${
      glare ? "radial-gradient(ellipse 240px 130px at 62% 38%, #ffffffc8, #ffffff70 45%, #fff0)" : "none"
    }; }
    .grain { position: absolute; inset: 0; width: 100%; height: 100%; opacity: ${dim ? 0.3 : 0.14}; mix-blend-mode: overlay; }
  </style>
  <svg width="0" height="0" style="position:absolute"><filter id="crease" x="-5%" y="-5%" width="110%" height="110%">
    <feTurbulence type="fractalNoise" baseFrequency="0.0035 0.007" numOctaves="2" seed="7" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="34" xChannelSelector="R" yChannelSelector="G"/></filter></svg>
  <div class="table"><div class="slip">${center(`<span class="big">${bill.restaurant}</span>`)}${bill.head.map(center).join("")}
${print(bill)}
<span class="big">${ends(bill.total[0], (bill.totalSign ?? "") + amount(bill, bill.total[1])).replace(/ {5}( *)/, (gap) => " ".repeat(Math.max(1, gap.length - 5)))}</span>
${rule}
${bill.foot.map(center).join("")}</div>
  <div class="light"></div><div class="dim"></div><div class="glare"></div>
  <svg class="grain"><filter id="g"><feTurbulence type="fractalNoise" baseFrequency="0.8" seed="3"/><feColorMatrix type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#g)"/></svg></div>`);
  const path = join(import.meta.dirname, `${bill.id}.jpg`);
  if (turn === 0) {
    await page.screenshot({ path, type: "jpeg", quality: 72 });
    continue;
  }
  // A phone held sideways or upside down, with nothing in the file to say so.
  const upright = (await page.screenshot({ type: "png" })).toString("base64");
  const quarter = turn % 180 !== 0;
  const viewport = quarter ? { width: 1200, height: 900 } : { width: 900, height: 1200 };
  const side = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  await side.setContent(
    `<body style="margin:0;overflow:hidden"><img src="data:image/png;base64,${upright}" style="position:absolute;width:900px;left:${quarter ? 150 : 0}px;top:${quarter ? -150 : 0}px;rotate:${turn}deg">`,
  );
  await side.screenshot({ path, type: "jpeg", quality: 72 });
  await side.close();
}
await browser.close();
