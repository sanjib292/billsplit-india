import { formatPrinted } from "@/lib/money";
import type { Share } from "@/lib/split";

/** How one person's amount adds up: their dishes, then their part of the tax and tip. */
export function ShareLines({ name, share }: { name: string; share: Share }) {
  return (
    <div className="mt-5 border-t border-dashed border-ink/30 pt-3 font-mono text-sm">
      <dl>
        {share.lines.map((line) => (
          <div key={line.itemId} className="flex justify-between gap-3 py-0.5">
            <dt>
              {line.name}
              {line.sharedBy > 1 && (
                <span className="text-ink-soft">, shared by {line.sharedBy}</span>
              )}
            </dt>
            <dd>{formatPrinted(line.paise)}</dd>
          </div>
        ))}
      </dl>
      <dl className="mt-2 border-t border-dashed border-ink/30 pt-2">
        {[...share.charges, { label: "Tip", paise: share.tipPaise }]
          .filter((line) => line.paise !== 0)
          .map((line, index) => (
            <div key={index} className="flex justify-between gap-3 py-0.5">
              <dt>{line.label}</dt>
              <dd>{formatPrinted(line.paise)}</dd>
            </div>
          ))}
      </dl>
      <p className="mt-1 flex justify-between gap-3 border-t border-ink/30 pt-2 text-base font-semibold">
        <span>{name}</span>
        <span>{formatPrinted(share.totalPaise)}</span>
      </p>
    </div>
  );
}
