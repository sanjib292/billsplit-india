"use client";

import { useState } from "react";
import { formatPaise, parseRupees } from "@/lib/money";
import { MAX_TIP_PAISE } from "@/lib/session";

const quickTips = [0, 5000, 10000, 20000];

const asTyped = (paise: number) =>
  paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);

export function TipField({
  tipPaise,
  onChange,
}: {
  tipPaise: number;
  onChange: (paise: number) => void;
}) {
  // What is being typed. It stays put while it is not an amount, so nothing typed is lost.
  const [draft, setDraft] = useState<string | null>(null);

  const problem = (text: string): string | null => {
    const paise = parseRupees(text);
    if (paise === null)
      return `Type an amount like 50 or 72.50. Still using ${formatPaise(tipPaise)}.`;
    if (paise > MAX_TIP_PAISE)
      return `The most is ${formatPaise(MAX_TIP_PAISE)}. Still using ${formatPaise(tipPaise)}.`;
    return null;
  };
  const error = draft === null ? null : problem(draft);

  return (
    <fieldset className="mt-5">
      <legend className="font-semibold">Tip you left</legend>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {quickTips.map((paise) => (
          <button
            key={paise}
            type="button"
            aria-pressed={draft === null && tipPaise === paise}
            onClick={() => {
              setDraft(null);
              onChange(paise);
            }}
            className="min-h-11 rounded-md border border-ink/25 px-3 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white"
          >
            {paise === 0 ? "None" : `₹${paise / 100}`}
          </button>
        ))}
        <label className="flex min-h-11 min-w-28 flex-1 items-center gap-1 rounded-md border border-ink/25 px-3 focus-within:border-ink">
          <span aria-hidden="true">₹</span>
          <input
            value={draft ?? asTyped(tipPaise)}
            inputMode="decimal"
            aria-label="Tip in rupees"
            aria-invalid={error !== null}
            aria-describedby={error ? "tip-error" : undefined}
            onChange={(event) => {
              const text = event.target.value;
              setDraft(text);
              if (problem(text) === null) onChange(parseRupees(text) ?? 0);
            }}
            onBlur={() => {
              if (error === null) setDraft(null);
            }}
            className="w-full min-w-0 bg-transparent py-2 text-base outline-none"
          />
        </label>
      </div>
      {error && (
        <p id="tip-error" role="alert" className="mt-2 text-sm font-medium text-chilli">
          {error}
        </p>
      )}
    </fieldset>
  );
}
