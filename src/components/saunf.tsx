import type { CSSProperties, ReactNode } from "react";
import type { Person } from "@/lib/session";

export function toneStyle(tone: number): CSSProperties {
  return { "--tone": `var(--tone-${tone})` } as CSSProperties;
}

/** A person's name on their saunf colour. */
export function Saunf({ person }: { person: Person }) {
  return (
    <span
      style={toneStyle(person.tone)}
      className="saunf inline-block rounded-full px-2.5 py-0.5 text-sm leading-5 font-medium"
    >
      {person.name}
    </span>
  );
}

export function SaunfDot({ tone }: { tone: number }) {
  return (
    <span style={toneStyle(tone)} className="saunf h-2.5 w-4 shrink-0 -rotate-12 rounded-full" />
  );
}

/** One name to tap. The dots show whose colour is whose. */
export function SaunfTab({
  tone,
  selected,
  tick = false,
  onSelect,
  children,
}: {
  tone?: number;
  selected: boolean;
  /** For choosing several: a tick takes the dot's place, so the names never move under a finger. */
  tick?: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={tone === undefined ? undefined : toneStyle(tone)}
      className={`flex min-h-11 items-center gap-2 rounded-full px-3.5 text-left leading-tight font-semibold outline-white ${
        selected
          ? tone === undefined
            ? "bg-slip text-ink"
            : "saunf"
          : "bg-white/10 text-white hover:bg-white/20"
      }`}
    >
      {selected && tick && (
        <svg viewBox="0 0 16 12" aria-hidden="true" className="h-3 w-4 shrink-0">
          <path d="m2 6 4 4 8-8" fill="none" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      )}
      {!selected && tone !== undefined && <SaunfDot tone={tone} />}
      <span>{children}</span>
    </button>
  );
}
