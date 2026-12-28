/**
 * Gets a phone photo ready for reading: finds the paper, works out how far it is tilted, and evens
 * out shadows. Plain arrays in and out, so it can be tested without a browser.
 */
export type Grey = { width: number; height: number; data: Uint8ClampedArray };
export type Box = { x0: number; y0: number; x1: number; y1: number };

const BLOCK = 8;
/** Darker than this counts as print once the light is even. */
const INK = 150;
/** Lighter than this counts as bare paper. */
const PAPER = 215;
/** How dark half the pixels of clear print are, counting the soft edges of each letter. */
const CLEAR_INK = 125;
/** Anything darker than this part of the paper's brightness is taken for the table. */
export const TABLE_LEVEL = 0.45;
/** For a second look at a bill in deep shadow, where the usual level would wipe out print. */
export const DEEP_SHADOW_LEVEL = 0.2;

export function toGrey(rgba: Uint8ClampedArray, width: number, height: number): Grey {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  }
  return { width, height, data };
}

/** How bright the paper is around each block. Print is thin, so the brightest pixels are paper. */
function paperLevels({ width, height, data }: Grey, block: number) {
  const cols = Math.ceil(width / block);
  const rows = Math.ceil(height / block);
  const peaks = new Float32Array(cols * rows);
  for (let y = 0; y < height; y += 1) {
    const row = Math.floor(y / block) * cols;
    for (let x = 0; x < width; x += 1) {
      const cell = row + Math.floor(x / block);
      if (data[y * width + x] > peaks[cell]) peaks[cell] = data[y * width + x];
    }
  }
  const levels = new Float32Array(peaks.length);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      let total = 0;
      let count = 0;
      for (let dr = -1; dr <= 1; dr += 1) {
        for (let dc = -1; dc <= 1; dc += 1) {
          if (r + dr < 0 || r + dr >= rows || c + dc < 0 || c + dc >= cols) continue;
          total += peaks[(r + dr) * cols + c + dc];
          count += 1;
        }
      }
      levels[r * cols + c] = total / count;
    }
  }
  return { cols, rows, levels };
}

const percentile = (values: Float32Array, part: number) =>
  Float32Array.from(values).sort()[Math.floor((values.length - 1) * part)];

/** The box around the biggest bright patch. The whole picture if nothing stands out as paper. */
export function findPaper(grey: Grey, tableLevel = TABLE_LEVEL): Box {
  const { cols, rows, levels } = paperLevels(grey, BLOCK);
  const table = percentile(levels, 0.95) * tableLevel;
  const isPaper = levels.map((level) => (level > table ? 1 : 0));
  const seen = new Uint8Array(levels.length);
  let best = { size: 0, c0: 0, r0: 0, c1: cols - 1, r1: rows - 1 };
  for (let start = 0; start < levels.length; start += 1) {
    if (!isPaper[start] || seen[start]) continue;
    const patch = { size: 0, c0: cols, r0: rows, c1: 0, r1: 0 };
    const queue = [start];
    seen[start] = 1;
    while (queue.length > 0) {
      const cell = queue.pop()!;
      const c = cell % cols;
      const r = (cell - c) / cols;
      patch.size += 1;
      patch.c0 = Math.min(patch.c0, c);
      patch.c1 = Math.max(patch.c1, c);
      patch.r0 = Math.min(patch.r0, r);
      patch.r1 = Math.max(patch.r1, r);
      const next = [c > 0 && cell - 1, c < cols - 1 && cell + 1, r > 0 && cell - cols, r < rows - 1 && cell + cols];
      for (const near of next) {
        if (near === false || seen[near] || !isPaper[near]) continue;
        seen[near] = 1;
        queue.push(near);
      }
    }
    if (patch.size > best.size) best = patch;
  }
  if (best.size < levels.length * 0.04) {
    return { x0: 0, y0: 0, x1: grey.width, y1: grey.height };
  }
  return {
    x0: best.c0 * BLOCK,
    y0: best.r0 * BLOCK,
    x1: Math.min(grey.width, (best.c1 + 1) * BLOCK),
    y1: Math.min(grey.height, (best.r1 + 1) * BLOCK),
  };
}

/**
 * Divides out the light, so paper is white everywhere and the table around it disappears. Faded
 * ink is then darkened until it is as black as print from a fresh roll.
 */
export function evenLight(grey: Grey, block = 24, tableLevel = TABLE_LEVEL): Grey {
  const { width, height, data } = grey;
  const { cols, rows, levels } = paperLevels(grey, block);
  const table = percentile(levels, 0.95) * tableLevel;
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < height; y += 1) {
    const gy = Math.max(0, Math.min(rows - 1, (y + 0.5) / block - 0.5));
    const r = Math.min(rows - 2, Math.floor(gy));
    const fy = rows > 1 ? gy - r : 0;
    for (let x = 0; x < width; x += 1) {
      const gx = Math.max(0, Math.min(cols - 1, (x + 0.5) / block - 0.5));
      const c = Math.min(cols - 2, Math.floor(gx));
      const fx = cols > 1 ? gx - c : 0;
      const at = (row: number, col: number) =>
        levels[Math.max(0, row) * cols + Math.max(0, col)];
      const level =
        (at(r, c) * (1 - fx) + at(r, c + 1) * fx) * (1 - fy) +
        (at(r + 1, c) * (1 - fx) + at(r + 1, c + 1) * fx) * fy;
      out[y * width + x] = level < table ? 255 : (data[y * width + x] / level) * 265;
    }
  }

  const counts = new Uint32Array(256);
  // Only the middle, because a strip of dark table at the edges would pass for strong ink.
  for (let y = Math.floor(height * 0.2); y < height * 0.8; y += 1) {
    for (let x = Math.floor(width * 0.2); x < width * 0.8; x += 1) counts[out[y * width + x]] += 1;
  }
  const marks = counts.slice(0, PAPER).reduce((total, count) => total + count, 0);
  let typical = 0;
  for (let passed = 0; typical < PAPER && passed + counts[typical] < marks / 2; typical += 1) {
    passed += counts[typical];
  }
  const boost = Math.min(2.2, (255 - CLEAR_INK) / (255 - typical));
  if (marks > 0 && boost > 1) {
    for (let i = 0; i < out.length; i += 1) out[i] = 255 - (255 - out[i]) * boost;
  }
  return { width, height, data: out };
}

/**
 * How far the lines of print lean, in degrees. Every angle is tried on the dark pixels, and the
 * right one is where they stack into the sharpest rows.
 */
export function findTilt(even: Grey, limit = 14): number {
  const { width, height, data } = even;
  const points: number[] = [];
  const step = Math.max(1, Math.floor((width * height) / 160_000));
  for (let i = 0; i < data.length; i += step) if (data[i] < INK) points.push(i);
  if (points.length < 200) return 0;
  const reach = Math.ceil(height + 2 * width * Math.tan((limit * Math.PI) / 180));
  const sharpness = (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const stack = new Uint32Array(reach);
    for (const i of points) {
      const x = i % width;
      const y = (i - x) / width;
      const row = Math.round(y - x * slope + (reach - height) / 2);
      if (row >= 0 && row < reach) stack[row] += 1;
    }
    let score = 0;
    for (const count of stack) score += count * count;
    return score;
  };
  let best = 0;
  for (const size of [1, 0.25]) {
    const from = size === 1 ? -limit : best - 1;
    const to = size === 1 ? limit : best + 1;
    let top = -1;
    for (let angle = from; angle <= to; angle += size) {
      const score = sharpness(angle);
      if (score > top) [top, best] = [score, angle];
    }
  }
  return best;
}
