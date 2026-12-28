import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { sampleBills } from "../src/lib/bills";

it("Amplify has a route for every page of every sample bill", () => {
  const config = readFileSync(join(import.meta.dirname, "../amplify.jsonc"), "utf8");
  const routes = JSON.parse(config.replace(/^\s*\/\/.*$/gm, "")).routes;
  const pages = sampleBills.flatMap(({ id }) => [`/bill/${id}`, `/bill/${id}/collect`]);
  expect(routes).toEqual(Object.fromEntries(pages.map((page) => [page, { to: `${page}.html` }])));
});
