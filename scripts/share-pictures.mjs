/**
 * Takes the two pictures other apps show for this site: the preview when the link is shared, and
 * the icon on an iPhone home screen. Run it again if the home page or the icon changes.
 *
 *   npm run share-pictures -- <url of the running app>
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const app = join(import.meta.dirname, "../src/app");
const browser = await chromium.launch({ channel: "chrome", headless: true });

const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await card.goto(process.argv[2] ?? "http://localhost:3000");
await card.evaluate(() => document.fonts.ready);
// Buttons do nothing in a picture, so they are left out.
await card.addStyleTag({
  content: `main a[href="/scan"], main a[href="/scan"] + p { display: none !important }`,
});
await card.screenshot({ path: join(app, "opengraph-image.jpg"), type: "jpeg", quality: 88 });

// iPhones round the corners themselves, so this one is square to the edge.
const icon = readFileSync(join(app, "icon.svg"), "utf8").replace(/ rx="\d+"/, "");
const tile = await browser.newPage({ viewport: { width: 180, height: 180 } });
await tile.setContent(`<body style="margin:0">${icon.replace("<svg", '<svg width="180"')}`);
await tile.screenshot({ path: join(app, "apple-icon.png") });
await browser.close();
