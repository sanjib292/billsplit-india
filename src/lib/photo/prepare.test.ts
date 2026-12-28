import { expect, it } from "vitest";
import { evenLight, findPaper, findTilt, toGrey, type Grey } from "./prepare";

/** A dark table with a bright slip of printed rows on it, the whole slip turned by `degrees`. */
function photo({ degrees = 0, light = () => 1 }: { degrees?: number; light?: (x: number) => number } = {}): Grey {
  const width = 400;
  const height = 480;
  const data = new Uint8ClampedArray(width * height).fill(60);
  const turn = (-degrees * Math.PI) / 180;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      // Where this pixel sits on the slip, measured from the slip's middle.
      const across = (x - 200) * Math.cos(turn) - (y - 240) * Math.sin(turn);
      const down = (x - 200) * Math.sin(turn) + (y - 240) * Math.cos(turn);
      if (Math.abs(across) >= 120 || Math.abs(down) >= 176) continue;
      const printed = Math.abs(across) < 100 && Math.abs(down) < 150;
      const ink = printed && Math.floor(down + 176) % 16 < 4 && Math.floor(across + 120) % 5 < 3;
      data[y * width + x] = (ink ? 50 : 235) * light(x);
    }
  }
  return { width, height, data };
}

it("turns colour into grey", () => {
  const { data } = toGrey(new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]), 2, 1);
  expect([...data]).toEqual([255, 0]);
});

it("finds the paper on the table", () => {
  const box = findPaper(photo());
  for (const [found, real] of [[box.x0, 80], [box.y0, 64], [box.x1, 320], [box.y1, 416]]) {
    expect(Math.abs(found - real)).toBeLessThanOrEqual(16);
  }
});

it("keeps the whole picture when no paper stands out", () => {
  const plain: Grey = { width: 80, height: 80, data: new Uint8ClampedArray(6400).fill(200) };
  expect(findPaper(plain)).toEqual({ x0: 0, y0: 0, x1: 80, y1: 80 });
});

it.each([-9, -4, 0, 3.5, 7])("measures a tilt of %d degrees", (degrees) => {
  expect(Math.abs(findTilt(evenLight(photo({ degrees }), 14)) - degrees)).toBeLessThanOrEqual(0.5);
});

it("darkens faded print", () => {
  const faded = photo();
  for (let i = 0; i < faded.data.length; i += 1) if (faded.data[i] === 50) faded.data[i] = 160;
  const { data, width } = evenLight(faded, 16);
  expect(data[194 * width + 131]).toBeLessThan(130);
});

it("makes paper white and keeps print dark, in shadow and out of it", () => {
  const source = photo({ light: (x) => (x < 200 ? 1 : 0.55) });
  const { data, width } = evenLight(source, 16);
  // On this slip, row 194 is a line of print and row 200 is the paper under it.
  for (const x of [131, 281]) {
    expect(data[194 * width + x], `ink at ${x}`).toBeLessThan(110);
    expect(data[200 * width + x], `paper at ${x}`).toBeGreaterThan(235);
  }
  expect(data[240 * width + 20], "table").toBe(255);
});
