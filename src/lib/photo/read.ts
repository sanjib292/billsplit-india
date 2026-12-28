import type { Worker } from "tesseract.js";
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
import { addsUp, legibility, readReceipt, type ReadBill, type Word } from "./receipt";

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
  const [{ createWorker, OEM, PSM }, { simd, relaxedSimd }] = await Promise.all([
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
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      preserve_interword_spaces: "1",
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

type Look = { bill: ReadBill; legible: number; turn: number; upright: HTMLCanvasElement };

const score = ({ bill, legible }: Look) =>
  (legible < LEGIBLE ? -5000 : 0) +
  (addsUp(bill) ? 1000 : 0) +
  bill.items.length * 10 -
  bill.items.filter((item) => item.doubt).length * 3 +
  (bill.totalPaise === null ? 0 : 20);

/**
 * Reads a photo of a bill on this device. If the first look is gibberish it tries the photo the
 * other ways up, and if it does not add up it looks again for print in deep shadow. A photo that
 * stays gibberish is refused, never passed off as food.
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

    const look = async (turn: number, tableLevel: number): Promise<Look> => {
      await pause(); // Lets the page draw before the heavy work.
      const { upright, even } = clean(photo, turn, tableLevel);
      const [from, room] = [done, (1 - done) * 0.7];
      onPart = (part) => onProgress(from + part * room, "read");
      const { data } = await worker.recognize(even, {}, { text: false, blocks: true });
      onPart = null;
      done = from + room;
      const rows = (data.blocks ?? []).flatMap((block) =>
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
      return { bill: readReceipt(rows), legible: legibility(rows), turn, upright };
    };

    let best = await look(0, TABLE_LEVEL);
    const again = async (turn: number, tableLevel: number) => {
      const next = await look(turn, tableLevel);
      if (score(next) > score(best)) best = next;
    };
    for (const turn of [90, 270, 180]) {
      if (best.legible < LEGIBLE) await again(turn, TABLE_LEVEL);
    }
    if (!addsUp(best.bill)) await again(best.turn, DEEP_SHADOW_LEVEL);
    if (best.legible < LEGIBLE || best.bill.items.length === 0) throw new PhotoError("no-bill");

    const { upright } = best;
    const picture = await new Promise<Blob | null>((resolve) =>
      upright.toBlob(resolve, "image/jpeg", 0.75),
    );
    return {
      bill: best.bill,
      picture: {
        url: picture ? URL.createObjectURL(picture) : "",
        width: upright.width,
        height: upright.height,
      },
    };
  } finally {
    onDownload = null;
    onPart = null;
    photo.close();
  }
}
