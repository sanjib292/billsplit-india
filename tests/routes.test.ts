import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { sampleBills } from "../src/lib/bills";

const root = join(import.meta.dirname, "..");

it("Amplify has a route for every page in the app", () => {
  const config = readFileSync(join(root, "amplify.jsonc"), "utf8");
  const routes = JSON.parse(config.replace(/^\s*\/\/.*$/gm, "")).routes;
  const pages = globSync("**/page.tsx", { cwd: join(root, "src/app") })
    .map((file) => `/${file.replaceAll("\\", "/").replace(/\/?page\.tsx$/, "")}`)
    .filter((page) => page !== "/")
    .flatMap((page) =>
      page.includes("[id]") ? sampleBills.map(({ id }) => page.replace("[id]", id)) : [page],
    );
  expect(routes).toEqual(Object.fromEntries(pages.map((page) => [page, { to: `${page}.html` }])));
});
