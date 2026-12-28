"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Bill } from "@/lib/bills";
import { emptyDraft, startDraft } from "@/lib/photo/draft";
import { holdPicture } from "@/lib/photo/picture";
import { loadReader, PhotoError, readPhoto, type PhotoProblem } from "@/lib/photo/read";
import { saveChecking, usePhotoBill } from "@/lib/store";
import { useProgress } from "./bill-folder";
import { TopBar } from "./top-bar";

const PRACTICE_PHOTO = "/practice-bill.jpg";

const problems: Record<PhotoProblem, { title: string; help: string }> = {
  "not-a-picture": {
    title: "This browser could not open that file",
    help: "Choose a JPG or PNG photo, or take a new one.",
  },
  "too-small": {
    title: "That picture is too small to read",
    help: "Use the original photo, not a thumbnail or a forwarded preview.",
  },
  "no-reader": {
    title: "The text reader did not load",
    help: "It needs a connection the first time. Check yours and try again.",
  },
  "no-bill": {
    title: "No bill lines were found in that photo",
    help: "Lay the bill flat, fill the frame with it, and keep your shadow off it.",
  },
};

/** Tells one photo from the next on this device. */
const newScanId = () => Date.now().toString(36);

type State =
  | { step: "choose" }
  | { step: "reading"; preview: string; part: number; downloading: boolean }
  | { step: "failed"; problem: PhotoProblem; source: Blob | string };

function LastBill({ bill }: { bill: Bill }) {
  const progress = useProgress(bill);
  if (progress === "All settled") return null;
  return (
    <p className="mt-5 border-t border-dashed border-ink/30 pt-4 leading-snug">
      <strong className="font-semibold">A new bill replaces your last one.</strong>{" "}
      {bill.restaurant}: {progress.charAt(0).toLowerCase() + progress.slice(1)}.
    </p>
  );
}

function PhotoButton({
  camera = false,
  className,
  onPhoto,
  children,
}: {
  camera?: boolean;
  className: string;
  onPhoto: (file: File) => void;
  children: string;
}) {
  return (
    <label
      className={`grid min-h-12 cursor-pointer place-items-center rounded-md px-4 text-lg font-semibold focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-ink ${className}`}
    >
      {children}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // So choosing the same photo again still counts.
          if (file) onPhoto(file);
        }}
      />
    </label>
  );
}

export function ScanScreen() {
  const router = useRouter();
  const lastBill = usePhotoBill();
  const [state, setState] = useState<State>({ step: "choose" });
  /** The reading in progress. Cancelling or leaving the page makes its result count for nothing. */
  const current = useRef(0);

  useEffect(() => {
    loadReader().catch(() => {}); // Starts the download early. A failure shows up when it matters.
    return () => {
      current.current += 1;
    };
  }, []);

  /** Reads a file the payer chose, or the practice photo from its address. */
  async function read(source: Blob | string) {
    const run = (current.current += 1);
    const live = () => current.current === run;
    const preview = typeof source === "string" ? source : URL.createObjectURL(source);
    const show = (part: number, step: "download" | "read") => {
      if (live()) setState({ step: "reading", preview, part, downloading: step === "download" });
    };
    show(0, "read");
    try {
      let file = source;
      if (typeof file === "string") {
        const response = await fetch(file);
        if (!response.ok) throw new PhotoError("no-reader");
        file = await response.blob();
      }
      const { bill, picture } = await readPhoto(file, show);
      if (!live()) return URL.revokeObjectURL(picture.url);
      const draft = startDraft(bill, newScanId());
      holdPicture(draft.scanId, picture);
      saveChecking(draft);
      router.push("/bill/photo/check");
    } catch (error) {
      if (!live()) return;
      const problem = error instanceof PhotoError ? error.problem : "no-reader";
      setState({ step: "failed", problem, source });
    } finally {
      if (preview !== source) URL.revokeObjectURL(preview);
    }
  }

  function typeIt() {
    saveChecking(emptyDraft(newScanId()));
    router.push("/bill/photo/check");
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-10">
      <TopBar back={{ href: "/", label: "All bills" }} />
      {state.step === "reading" ? (
        <section aria-label="Reading your bill" className="text-white">
          <div role="status">
            <h1 className="text-2xl leading-tight font-bold">
              {state.downloading ? "Getting the reader ready" : "Reading your bill"}
            </h1>
          </div>
          <p className="mt-1 leading-snug text-folder-soft">
            {state.downloading
              ? "The first photo downloads about 5 MB. After that it is quick."
              : "This happens on your device. The photo is not uploaded."}
          </p>
          <div className="relative mx-auto mt-4 w-fit overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element -- a local photo, nothing to optimise */}
            <img
              src={state.preview}
              alt="The photo being read"
              className="max-h-[60dvh] w-auto max-w-full"
            />
            <div
              className="absolute inset-x-0 top-0 bg-(--tone-2) mix-blend-multiply transition-[height] duration-300"
              style={{ height: `${Math.round(state.part * 100)}%` }}
            />
          </div>
          <progress className="sr-only" max={1} value={state.part} aria-label="Reading progress" />
          <button
            type="button"
            onClick={() => {
              current.current += 1;
              setState({ step: "choose" });
            }}
            className="mt-3 min-h-11 px-1 underline underline-offset-4"
          >
            Stop reading
          </button>
        </section>
      ) : (
        <section className="slip px-5 pt-7">
          {state.step === "failed" ? (
            <div role="alert">
              <h1 className="text-2xl leading-tight font-bold">{problems[state.problem].title}</h1>
              <p className="mt-2 text-lg leading-snug text-ink-soft">
                {problems[state.problem].help}
              </p>
            </div>
          ) : (
            <>
              <h1 className="text-2xl leading-tight font-bold">Photograph the whole bill</h1>
              <p className="mt-2 text-lg leading-snug text-ink-soft">
                Lay it flat, fill the frame with it, and keep your shadow off it. The photo is read
                on your device and never uploaded.
              </p>
            </>
          )}
          <div className="mt-6 grid gap-2.5">
            {state.step === "failed" && state.problem === "no-reader" && (
              <button
                type="button"
                onClick={() => read(state.source)}
                className="min-h-12 rounded-md bg-folder px-4 text-lg font-semibold text-white"
              >
                Try again
              </button>
            )}
            <PhotoButton
              camera
              onPhoto={read}
              className={`hidden pointer-coarse:grid ${
                state.step === "failed" && state.problem === "no-reader"
                  ? "border border-ink/30"
                  : "bg-folder text-white"
              }`}
            >
              Take a photo
            </PhotoButton>
            <PhotoButton
              onPhoto={read}
              className="border border-ink/30 pointer-fine:border-folder pointer-fine:bg-folder pointer-fine:text-white"
            >
              Choose a photo
            </PhotoButton>
          </div>
          <div className="mt-5 border-t border-dashed border-ink/30 pt-3">
            <p className="font-semibold">No bill with you?</p>
            <button
              type="button"
              onClick={() => read(PRACTICE_PHOTO)}
              className="mt-1 flex w-full items-center gap-4 text-left leading-snug"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- also the photo that is read */}
              <img
                src={PRACTICE_PHOTO}
                alt=""
                width={1800}
                height={2400}
                className="w-20 shrink-0 -rotate-3"
              />
              <span>
                <span className="underline underline-offset-4">Read our creased practice bill</span>
                <span className="mt-1 block text-ink-soft">
                  Tilted and half in shadow. It gets the same reading as yours.
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={typeIt}
              className="mt-2 block min-h-11 text-left underline underline-offset-4"
            >
              Type a bill in yourself
            </button>
          </div>
          {lastBill && <LastBill bill={lastBill} />}
        </section>
      )}
    </main>
  );
}
