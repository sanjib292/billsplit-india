import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const src = join(import.meta.dirname, "../src");
const files = readdirSync(src, { recursive: true, encoding: "utf8" }).filter((file) =>
  /\.tsx?$/.test(file),
);

it("finds source files to check", () => {
  expect(files.length).toBeGreaterThan(0);
});

it.each(files)("%s has no em dash in its copy", (file) => {
  expect(readFileSync(join(src, file), "utf8")).not.toMatch(/\u2014|&mdash;/);
});
