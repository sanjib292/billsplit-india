"use client";

import { clearSaved } from "@/lib/store";

export default function ErrorScreen({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-5 py-10">
      <section className="slip px-6 pt-8">
        <h1 className="text-2xl leading-tight font-bold">This bill did not open</h1>
        <p className="mt-2 text-lg leading-snug text-ink-soft">
          Try again. If it keeps happening, clear the bills saved on this device and start over.
        </p>
        <div className="mt-6 grid gap-2">
          <button
            type="button"
            onClick={retry}
            className="min-h-12 rounded-md bg-folder px-4 font-semibold text-white"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => {
              clearSaved();
              retry();
            }}
            className="min-h-12 rounded-md border border-ink/30 px-4 font-semibold"
          >
            Clear saved bills
          </button>
        </div>
      </section>
    </main>
  );
}
