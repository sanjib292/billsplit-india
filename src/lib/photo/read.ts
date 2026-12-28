import type { PSM, Worker } from "tesseract.js";
import {
  type Box,
  DEEP_SHADOW_LEVEL,
  evenLight,
  findPaper,
  findTilt,
  TABLE_LEVEL,
  toGrey,
  type Grey,
} from "./prepare";
import {
  addsUp,
  foodLegibility,
  isUpright,
  legibility,
  mergeLooks,
  printArea,
  readReceipt,
  type ReadBill,
  type Word,
} from "./receipt";

export type PhotoProblem = "not-a-picture" | "too-small" | "no-reader" | "no-bill";

export class PhotoError extends Error {
  constructor(readonly problem: PhotoProblem) {
    super(problem);
  }
}

/** The photo, cropped to the paper and straightened. Boxes on read items are measured on it. */
export type Picture = { url: string; width: number; height: number };
export type Reading = { bill: ReadBill; picture: Picture };

/** Slow is fine as long as something keeps arriving. */
const STALL_LIMIT = 30_000;
const SETUP_LIMIT = 300_000;
/** How big the two downloads are once unpacked. Only used to show progress. */
const LANGUAGE_BYTES = 2_952_873;
const ENGINE_BYTES = 3_900_000;
const SMALLEST = 300;
const LONGEST = 2600;
const PAPER_WIDTH = 1500;
/** Real print comes back at 0.9 or more. Shadows and sideways photos read as gibberish below this. */
const LEGIBLE = 0.65;
const CLOSE_UP = 0.5;
/** After this long, a bill that is clear but does not add up goes to the payer to fix. */
const PATIENCE = 12_000;
/** How the reader expects the print to be laid out. The library only has these names once loaded. */
const ONE_BLOCK = "6" as PSM;
const ONE_COLUMN = "4" as PSM;

type OnProgress = (part: number, step: "download" | "read") => void;

let reader: Promise<Worker> | null = null;
let loaded = false;
let onDownload: ((part: number) => void) | null = null;
let onPart: ((part: number) => void) | null = null;

/**
 * Fetches a file into the browser's cache and reports its size as it arrives. The library then
 * finds it there. It could be handed over directly, but version 7 mistakes the data for a name.
 */
async function download(url: string, signal: AbortSignal, onBytes: (bytes: number) => void) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new PhotoError("no-reader");
  let bytes = 0;
  const stream = response.body.getReader();
  for (let next = await stream.read(); !next.done; next = await stream.read()) {
    bytes += next.value.length;
    onBytes(bytes);
  }
}

async function startReader(files: string): Promise<Worker> {
  const [{ createWorker, OEM }, { simd, relaxedSimd }] = await Promise.all([
    import("tesseract.js"),
    import("wasm-feature-detect"),
  ]);
  // The library picks its engine the same way. Fetching it here first lets us show progress.
  const build = (await relaxedSimd()) ? "relaxedsimd-lstm" : (await simd()) ? "simd-lstm" : "lstm";
  const engine = `${files}/tesseract-core-${build}.wasm.js`;

  const stopped = new AbortController();
  let stall: ReturnType<typeof setTimeout> | undefined;
  const parts = { language: 0, engine: 0 };
  const arrived = (file: keyof typeof parts, part: number) => {
    clearTimeout(stall);
    stall = setTimeout(() => stopped.abort(), STALL_LIMIT);
    parts[file] = Math.min(1, part);
    onDownload?.(parts.language * 0.67 + parts.engine * 0.33);
  };
  arrived("engine", 0);
  try {
    await Promise.all([
      download(`${files}/eng.traineddata.gz`, stopped.signal, (bytes) =>
        arrived("language", bytes / LANGUAGE_BYTES),
      ),
      download(engine, stopped.signal, (bytes) => arrived("engine", bytes / ENGINE_BYTES)),
    ]);
    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: `${files}/worker.min.js`,
      corePath: engine,
      langPath: files,
      workerBlobURL: false,
      logger: ({ status, progress }) => {
        if (status === "recognizing text") onPart?.(progress);
      },
      errorHandler: () => {}, // Failures come back through the promises below.
    });
    await worker.setParameters({
      tessedit_pageseg_mode: ONE_BLOCK,
      preserve_interword_spaces: "1",
      // The reader's working notes would otherwise show up as errors in the browser's console.
      debug_file: "/dev/null",
    });
    loaded = true;
    return worker;
  } finally {
    clearTimeout(stall);
    stopped.abort(); // If one file failed, stop the other.
  }
}

/** Loads the reader from our own site. Safe to call early and often: it only loads once. */
export function loadReader(): Promise<Worker> {
  if (!reader) {
    const tooSlow = new Promise<never>((_, reject) => setTimeout(reject, SETUP_LIMIT));
    reader = Promise.race([startReader(`${window.location.origin}/reader`), tooSlow]).catch(() => {
      reader = null; // So the next try starts again.
      throw new PhotoError("no-reader");
    });
  }
  return reader;
}

async function decode(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file);
  } catch {
    // Safari opens some iPhone photos only through an image element.
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return await createImageBitmap(image);
    } catch {
      throw new PhotoError("not-a-picture");
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new PhotoError("not-a-picture");
  context.imageSmoothingQuality = "high";
  return { canvas, context };
}

function greyOf({ canvas, context }: ReturnType<typeof surface>): Grey {
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return toGrey(data, canvas.width, canvas.height);
}

function show(grey: Grey): HTMLCanvasElement {
  const { canvas, context } = surface(grey.width, grey.height);
  const image = context.createImageData(grey.width, grey.height);
  for (let i = 0, at = 0; i < grey.data.length; i += 1, at += 4) {
    image.data[at] = image.data[at + 1] = image.data[at + 2] = grey.data[i];
    image.data[at + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

/** Crops to the paper, turns it upright and evens the light. */
function clean(photo: ImageBitmap, turn: number, tableLevel: number) {
  const quarter = turn % 180 !== 0;
  const width = quarter ? photo.height : photo.width;
  const height = quarter ? photo.width : photo.height;

  /** Draws part of the photo, turned by whole quarters and then by a small tilt. */
  const draw = (area: { x: number; y: number; w: number; h: number }, scale: number, tilt: number) => {
    const target = surface(area.w * scale, area.h * scale);
    const { canvas, context } = target;
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((-tilt * Math.PI) / 180);
    context.scale(scale, scale);
    context.translate(width / 2 - (area.x + area.w / 2), height / 2 - (area.y + area.h / 2));
    context.rotate((turn * Math.PI) / 180);
    context.drawImage(photo, -photo.width / 2, -photo.height / 2);
    return target;
  };

  const small = 480 / Math.max(width, height);
  const paper = findPaper(greyOf(draw({ x: 0, y: 0, w: width, h: height }, small, 0)), tableLevel);
  const area = {
    x: paper.x0 / small,
    y: paper.y0 / small,
    w: (paper.x1 - paper.x0) / small,
    h: (paper.y1 - paper.y0) / small,
  };
  const tilt = findTilt(evenLight(greyOf(draw(area, 700 / area.w, 0)), 14, tableLevel));
  const scale = Math.min(PAPER_WIDTH / area.w, LONGEST / area.h, 2.5);
  const upright = draw(area, scale, tilt);
  const even = show(evenLight(greyOf(upright), 24, tableLevel));
  return { upright: upright.canvas, even };
}

type Symbols = { text: string; confidence: number; bbox: Box }[];

/** What the first character of a word looks like beside the rest of it. */
function startOf([first, ...rest]: Symbols): Pick<Word, "weakStart" | "wideStart"> {
  if (!first || rest.length === 0) return {};
  const width = ({ bbox }: Symbols[number]) => bbox.x1 - bbox.x0;
  const digits = rest.filter(({ text }) => /\d/.test(text)).map(width).sort((a, b) => a - b);
  return {
    weakStart: Math.min(...rest.map(({ confidence }) => confidence)) - first.confidence,
    wideStart: digits.length > 0 && width(first) > digits[Math.floor(digits.length / 2)] * 1.6,
  };
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 0));

type Look = {
  bill: ReadBill;
  rows: Word[][];
  clear: boolean;
  turn: number;
  upright: HTMLCanvasElement;
  even: HTMLCanvasElement;
};

const score = ({ bill, clear }: Look) =>
  (clear ? 0 : -5000) +
  (addsUp(bill) ? 1000 : 0) +
  bill.items.length * 10 -
  bill.items.filter((item) => item.doubt).length * 3 +
  (bill.totalPaise === null ? 0 : 20);

/** A bill that adds up was read well, whatever the logo above it came out as. */
const isClear = (rows: Word[][], bill: ReadBill) =>
  addsUp(bill) || Math.max(legibility(rows), foodLegibility(rows, bill)) >= LEGIBLE;

/** Cuts out one part of a picture, at half its size. The reader sees some faint lines better small. */
function closeUp(from: HTMLCanvasElement, { x0, y0, x1, y1 }: Box) {
  const { canvas, context } = surface((x1 - x0) * CLOSE_UP, (y1 - y0) * CLOSE_UP);
  context.drawImage(from, x0, y0, x1 - x0, y1 - y0, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/**
 * Reads a photo of a bill on this device. If the first look is gibberish it tries the photo the
 * other ways up. If the bill does not add up it looks closer at the print, without the table around
 * it, and then for print in deep shadow. A photo that stays gibberish is refused, never passed off
 * as food.
 */
export async function readPhoto(file: Blob, onProgress: OnProgress): Promise<Reading> {
  const photo = await decode(file);
  try {
    if (Math.max(photo.width, photo.height) < SMALLEST) throw new PhotoError("too-small");
    /** Each step fills part of what is left, so the progress never goes backwards. */
    let done = 0.05;
    if (!loaded) {
      done = 0.6;
      onDownload = (part) => onProgress(part * done, "download");
    }
    const worker = await loadReader();
    onDownload = null;
    onProgress(done, "read");

    const recognise = async (picture: HTMLCanvasElement): Promise<Word[][]> => {
      const [from, room] = [done, (1 - done) * 0.6];
      onPart = (part) => onProgress(from + part * room, "read");
      const { data } = await worker.recognize(picture, {}, { text: false, blocks: true });
      onPart = null;
      done = from + room;
      return (data.blocks ?? []).flatMap((block) =>
        block.paragraphs.flatMap((paragraph) =>
          paragraph.lines.map((line) =>
            line.words.map(({ text, confidence, bbox, symbols }): Word => {
              // Crushed paper can leave a blank in front of a word.
              const printed = symbols.filter((symbol) => symbol.text.trim() !== "");
              return { text: text.trim(), confidence, box: bbox, ...startOf(printed) };
            }),
          ),
        ),
      );
    };
    const judge = (rows: Word[][], from: Pick<Look, "turn" | "upright" | "even">): Look => {
      const bill = readReceipt(rows);
      return { ...from, rows, bill, clear: isClear(rows, bill) };
    };
    const look = async (turn: number, tableLevel: number): Promise<Look> => {
      await pause(); // Lets the page draw before the heavy work.
      const cleaned = clean(photo, turn, tableLevel);
      return judge(await recognise(cleaned.even), { turn, ...cleaned });
    };
    const lookCloser = async (last: Look, layout: PSM): Promise<Look> => {
      const area = printArea(last.rows, last.even);
      await worker.setParameters({ tessedit_pageseg_mode: layout });
      try {
        const rows = await recognise(closeUp(last.even, area));
        const back = (value: number, start: number) => start + value / CLOSE_UP;
        const placed = rows.map((row) =>
          row.map((word) => ({
            ...word,
            box: {
              x0: back(word.box.x0, area.x0),
              y0: back(word.box.y0, area.y0),
              x1: back(word.box.x1, area.x0),
              y1: back(word.box.y1, area.y0),
            },
          })),
        );
        return judge(placed, last);
      } finally {
        await worker.setParameters({ tessedit_pageseg_mode: ONE_BLOCK });
      }
    };

    const started = performance.now();
    let best = await look(0, TABLE_LEVEL);
    const settled = () =>
      addsUp(best.bill) || (best.clear && performance.now() - started > PATIENCE);
    const consider = (next: Look) => {
      if (score(next) > score(best)) best = next;
    };
    const turnIt = async () => {
      for (const turn of [90, 270, 180]) {
        if (!best.clear) consider(await look(turn, TABLE_LEVEL));
      }
    };
    const upright = isUpright(best.rows);
    if (!upright) await turnIt();
    for (const layout of [ONE_BLOCK, ONE_COLUMN]) {
      if (settled()) break;
      const last = best;
      const closer = await lookCloser(last, layout);
      consider(closer);
      consider(judge(mergeLooks(last.rows, closer.rows), last));
    }
    if (!settled()) consider(await look(best.turn, DEEP_SHADOW_LEVEL));
    if (upright) await turnIt();
    if (!best.clear || best.bill.items.length === 0) throw new PhotoError("no-bill");

    const picture = await new Promise<Blob | null>((resolve) =>
      best.upright.toBlob(resolve, "image/jpeg", 0.75),
    );
    return {
      bill: best.bill,
      picture: {
        url: picture ? URL.createObjectURL(picture) : "",
        width: best.upright.width,
        height: best.upright.height,
      },
    };
  } finally {
    onDownload = null;
    onPart = null;
    photo.close();
  }
}
