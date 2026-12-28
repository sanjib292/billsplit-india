/**
 * Puts the text reader (Tesseract, Apache 2.0) in public/reader so the app serves it itself.
 * Without this the library fetches it from an outside CDN. Runs before every dev start and build.
 */
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const folder = (name) => dirname(require.resolve(`${name}/package.json`));
const to = join(import.meta.dirname, "../public/reader");

rmSync(to, { recursive: true, force: true });
mkdirSync(to, { recursive: true });

const copy = (from, name) => cpSync(from, join(to, name));
copy(join(folder("tesseract.js"), "dist/worker.min.js"), "worker.min.js");
copy(
  join(folder("@tesseract.js-data/eng"), "4.0.0_best_int/eng.traineddata.gz"),
  "eng.traineddata.gz",
);
// The browser picks the fastest of these it can run.
for (const build of ["lstm", "simd-lstm", "relaxedsimd-lstm"]) {
  const file = `tesseract-core-${build}.wasm.js`;
  copy(join(folder("tesseract.js-core"), file), file);
}
copy(join(folder("tesseract.js"), "LICENSE.md"), "LICENSE.txt");
