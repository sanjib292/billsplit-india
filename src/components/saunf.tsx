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

/** Picks one person out of the dish. The one in hand is filled, the others show a dot. */
export function SaunfTab({
  tone,
  selected,
  onSelect,
  children,
}: {
  tone?: number;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      style={tone === undefined ? undefined : toneStyle(tone)}
      className={`flex min-h-11 items-center gap-2 rounded-full outline-white px-3.5 py-1 text-left leading-tight ${
        selected
          ? tone === undefined
            ? "bg-slip text-ink"
            : "saunf"
          : "bg-white/10 text-white hover:bg-white/20"
      }`}
    >
      {!selected && tone !== undefined && (
        <span className="saunf h-2.5 w-4 shrink-0 -rotate-12 rounded-full" />
      )}
      <span>{children}</span>
    </button>
  );
}
