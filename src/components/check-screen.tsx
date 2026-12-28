"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatPaise, formatPrinted, parseRupees } from "@/lib/money";
import {
  isReady,
  linesTotal,
  MAX_ITEMS,
  MAX_LINE_PAISE,
  MAX_QTY,
  missingPaise,
  newLineId,
  type Draft,
  type DraftCharge,
  type DraftItem,
} from "@/lib/photo/draft";
import { pictureOf } from "@/lib/photo/picture";
import type { Box } from "@/lib/photo/prepare";
import type { Picture } from "@/lib/photo/read";
import { finishChecking, saveChecking } from "@/lib/store";
import { TopBar } from "./top-bar";

const asTyped = (paise: number) =>
  paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);

const field = "min-h-11 w-full min-w-0 rounded-md border border-ink/40 bg-slip px-3 text-base";

/** The strip of the photo a line was read from, so it can be compared without hunting for it. */
function PhotoStrip({ picture, box }: { picture: Picture; box: Box }) {
  const pad = (box.y1 - box.y0) * 0.35;
  const view = [box.x0 - 12, box.y0 - pad, box.x1 - box.x0 + 24, box.y1 - box.y0 + pad * 2];
  return (
    <svg
      viewBox={view.join(" ")}
      role="img"
      aria-label="This line on your photo"
      className="my-1.5 block w-full"
    >
      <image href={picture.url} width={picture.width} height={picture.height} />
    </svg>
  );
}

type Editing = { kind: "item" | "charge" | "total"; id: string | null };
type Saved = { name: string; qty: number; paise: number };

function LineEditor({
  kind,
  start,
  strip,
  onSave,
  onRemove,
  onClose,
}: {
  kind: Editing["kind"];
  start: Saved | null;
  strip?: { picture: Picture; box: Box };
  onSave: (line: Saved) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(start?.name ?? "");
  const [qty, setQty] = useState(String(start?.qty ?? 1));
  const [amount, setAmount] = useState(start ? asTyped(Math.abs(start.paise)) : "");
  const [less, setLess] = useState((start?.paise ?? 0) < 0);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const paise = parseRupees(amount);
    const count = kind === "item" ? Number(qty) : 1;
    const problem =
      kind !== "total" && name.trim() === ""
        ? kind === "item"
          ? "Type what was ordered."
          : "Type what this charge is for."
        : !Number.isInteger(count) || count < 1 || count > MAX_QTY
          ? `Quantity has to be a whole number from 1 to ${MAX_QTY}.`
          : paise === null || paise === 0
            ? "Type an amount like 240 or 72.50."
            : paise > MAX_LINE_PAISE
              ? `The most for one line is ${formatPaise(MAX_LINE_PAISE)}.`
              : null;
    setError(problem);
    if (problem === null) onSave({ name: name.trim(), qty: count, paise: less ? -paise! : paise! });
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="bg-ink/5 px-5 py-3"
    >
      {strip && <PhotoStrip {...strip} />}
      <div className="flex flex-wrap gap-2">
        {kind !== "total" && (
          <label className="w-full">
            <span className="text-sm font-semibold">{kind === "item" ? "Item" : "Charge"}</span>
            <input
              autoFocus={start === null}
              value={name}
              maxLength={40}
              autoComplete="off"
              onChange={(event) => setName(event.target.value)}
              className={field}
            />
          </label>
        )}
        {kind === "item" && (
          <label className="w-20">
            <span className="text-sm font-semibold">Quantity</span>
            <input
              value={qty}
              inputMode="numeric"
              autoComplete="off"
              onChange={(event) => setQty(event.target.value)}
              className={field}
            />
          </label>
        )}
        <label className="min-w-32 flex-1">
          <span className="text-sm font-semibold">
            {kind === "item" ? "Amount for the line, in rupees" : "Amount in rupees"}
          </span>
          <input
            autoFocus={start !== null}
            value={amount}
            inputMode="decimal"
            autoComplete="off"
            onChange={(event) => setAmount(event.target.value)}
            className={field}
          />
        </label>
      </div>
      {kind === "charge" && (
        <label className="mt-1 flex min-h-11 items-center gap-2.5">
          <input
            type="checkbox"
            checked={less}
            onChange={(event) => setLess(event.target.checked)}
            className="size-5 accent-folder"
          />
          Takes money off the bill
        </label>
      )}
      {error && (
        <p role="alert" className="mt-2 font-medium text-chilli">
          {error}
        </p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <button type="submit" className="min-h-11 rounded-md bg-ink px-5 font-semibold text-white">
          Save
        </button>
        <button type="button" onClick={onClose} className="min-h-11 px-3 underline underline-offset-4">
          Cancel
        </button>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="ml-auto min-h-11 px-3 text-chilli underline underline-offset-4"
          >
            Remove
          </button>
        )}
      </div>
    </form>
  );
}

const lineButton = "flex min-h-11 w-full justify-between gap-3 px-5 py-2 text-left font-mono -outline-offset-4 hover:bg-ink/5";

export function CheckScreen({ saved }: { saved: Draft }) {
  const router = useRouter();
  const [draft, setDraft] = useState(saved);
  const [editing, setEditing] = useState<Editing | null>(null);
  const picture = pictureOf(draft.scanId);

  const added = linesTotal(draft);
  const missing = missingPaise(draft);
  const ready = isReady(draft);
  const doubts = draft.items.filter((item) => item.doubt).length;

  function change(next: Partial<Draft>) {
    const changed = { ...draft, ...next };
    setDraft(changed);
    saveChecking(changed);
    setEditing(null);
  }

  const isOpen = (kind: Editing["kind"], id: string | null) =>
    editing?.kind === kind && editing.id === id;

  function saveItem(id: string | null, line: Saved) {
    const item = { ...line, doubt: null };
    change({
      items: id
        ? draft.items.map((old) => (old.id === id ? { ...old, ...item } : old))
        : [...draft.items, { ...item, id: newLineId(), box: null }],
    });
  }

  function saveCharge(id: string | null, { name: label, paise }: Saved) {
    change({
      charges: id
        ? draft.charges.map((old) => (old.id === id ? { ...old, label, paise } : old))
        : [...draft.charges, { id: newLineId(), label, paise }],
    });
  }

  const close = () => setEditing(null);
  const addItem = () => setEditing({ kind: "item", id: null });

  return (
    <main className="mx-auto max-w-md px-4 lg:max-w-5xl">
      <TopBar back={{ href: "/scan", label: "New photo" }} />
      <div className="lg:grid lg:grid-cols-[27rem_1fr] lg:items-start lg:gap-14 lg:pb-16">
        <section aria-label="What was read" className="slip pt-6">
          <header className="px-5 text-center">
            <h1 className="sr-only">Check the bill</h1>
            <textarea
              value={draft.restaurant}
              rows={1}
              maxLength={48}
              placeholder="Restaurant name"
              aria-label="Restaurant name"
              autoComplete="off"
              onChange={(event) => {
                const next = { ...draft, restaurant: event.target.value.replace(/\s+/g, " ") };
                setDraft(next);
                saveChecking(next);
              }}
              className="field-sizing-content block min-h-11 w-full resize-none rounded-md bg-transparent py-1 text-center text-2xl leading-tight font-bold placeholder:font-normal placeholder:text-ink-soft"
            />
            {draft.printed && <p className="font-mono text-sm text-ink-soft">{draft.printed}</p>}
            {draft.items.length > 0 && <p className="mt-1 text-ink-soft">Tap a line to fix it.</p>}
          </header>

          <ul aria-label="Items" className="mt-4 border-t border-dashed border-ink/30">
            {draft.items.map((item: DraftItem) => (
              <li key={item.id} className="border-b border-dashed border-ink/30">
                {isOpen("item", item.id) ? (
                  <LineEditor
                    kind="item"
                    start={item}
                    strip={picture && item.box ? { picture, box: item.box } : undefined}
                    onSave={(line) => saveItem(item.id, line)}
                    onRemove={() => change({ items: draft.items.filter(({ id }) => id !== item.id) })}
                    onClose={close}
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing({ kind: "item", id: item.id })}
                      className={lineButton}
                    >
                      <span>
                        {item.name}
                        {item.qty > 1 && <span className="whitespace-nowrap"> x{item.qty}</span>}
                      </span>
                      <span>{formatPrinted(item.paise)}</span>
                    </button>
                    {item.doubt && (
                      <div className="mx-5 mb-3 rounded-md bg-(--tone-2) px-3 py-2">
                        {picture && item.box && <PhotoStrip picture={picture} box={item.box} />}
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm leading-snug">{item.doubt}</p>
                          <button
                            type="button"
                            aria-label={`It is right: ${item.name}`}
                            onClick={() =>
                              change({
                                items: draft.items.map((old) =>
                                  old.id === item.id ? { ...old, doubt: null } : old,
                                ),
                              })
                            }
                            className="min-h-11 shrink-0 px-2 font-semibold underline underline-offset-4"
                          >
                            It is right
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
          {isOpen("item", null) ? (
            <LineEditor
              kind="item"
              start={null}
              onSave={(line) => saveItem(null, line)}
              onClose={close}
            />
          ) : (
            draft.items.length < MAX_ITEMS && (
              <button
                type="button"
                onClick={addItem}
                className="min-h-11 px-5 underline underline-offset-4"
              >
                Add an item
              </button>
            )
          )}

          <ul aria-label="Charges" className="mt-2 border-t border-ink/30 pt-1 text-sm">
            {draft.charges.map((charge: DraftCharge) => (
              <li key={charge.id}>
                {isOpen("charge", charge.id) ? (
                  <LineEditor
                    kind="charge"
                    start={{ name: charge.label, qty: 1, paise: charge.paise }}
                    onSave={(line) => saveCharge(charge.id, line)}
                    onRemove={() =>
                      change({ charges: draft.charges.filter(({ id }) => id !== charge.id) })
                    }
                    onClose={close}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setEditing({ kind: "charge", id: charge.id })}
                    className={lineButton}
                  >
                    <span>{charge.label}</span>
                    <span>{formatPrinted(charge.paise)}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
          {isOpen("charge", null) ? (
            <LineEditor
              kind="charge"
              start={null}
              onSave={(line) => saveCharge(null, line)}
              onClose={close}
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditing({ kind: "charge", id: null })}
              className="min-h-11 px-5 underline underline-offset-4"
            >
              Add tax, a charge or a discount
            </button>
          )}

          <div className="mt-2 border-t-2 border-ink">
            {isOpen("total", null) ? (
              <LineEditor
                kind="total"
                start={{ name: "", qty: 1, paise: draft.totalPaise ?? added }}
                onSave={({ paise }) => change({ totalPaise: paise })}
                onClose={close}
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditing({ kind: "total", id: null })}
                className={`${lineButton} items-baseline`}
              >
                <span className="font-sans font-semibold">Total on the bill</span>
                <span className="double-width font-sans text-3xl leading-none">
                  {draft.totalPaise === null ? "Not set" : formatPaise(draft.totalPaise)}
                </span>
              </button>
            )}
          </div>
        </section>

        <section
          aria-label="Does it add up"
          className={`${editing ? "max-lg:hidden" : ""} sticky bottom-0 z-10 -mx-4 mt-6 bg-folder-deep px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] text-white shadow-[0_-8px_24px_#2a0410] lg:top-8 lg:bottom-auto lg:mx-0 lg:mt-0 lg:p-6 lg:shadow-none`}
        >
          <div aria-live="polite">
            <h2 className="text-xl leading-tight font-semibold lg:text-3xl">
              {draft.items.length === 0
                ? "Add what was ordered"
                : missing === null
                  ? "What was the total?"
                  : missing > 0
                    ? `${formatPaise(missing)} is missing`
                    : missing < 0
                      ? `${formatPaise(-missing)} too much`
                      : doubts > 0
                        ? `It adds up. Look at ${doubts === 1 ? "one line" : `${doubts} lines`}`
                        : "Every line adds up"}
            </h2>
            {editing && (
              <p className="mt-1 leading-snug text-folder-soft">Save or cancel the open line first.</p>
            )}
            {!editing && draft.items.length > 0 && missing !== 0 && (
              <p className="mt-1 leading-snug text-folder-soft">
                {missing === null
                  ? `The lines come to ${formatPaise(added)}.`
                  : `The lines come to ${formatPaise(added)} and the bill says ${formatPaise(draft.totalPaise!)}. Fix a line, or choose:`}
              </p>
            )}
          </div>
          <div className="mt-3 grid gap-2">
            {editing ? null : draft.items.length === 0 ? (
              <button
                type="button"
                onClick={addItem}
                className="min-h-12 rounded-md bg-slip px-4 text-lg font-semibold text-ink"
              >
                Add an item
              </button>
            ) : ready ? (
              <button
                type="button"
                onClick={() => {
                  finishChecking(draft);
                  router.push("/bill/photo");
                }}
                className="min-h-12 rounded-md bg-slip px-4 text-lg font-semibold text-ink"
              >
                Split this bill
              </button>
            ) : (
              <>
                {missing !== null && missing > 0 && (
                  <button
                    type="button"
                    onClick={() => saveItem(null, { name: "Missed item", qty: 1, paise: missing })}
                    className="min-h-12 rounded-md bg-slip px-4 text-lg font-semibold text-ink"
                  >
                    Add an item for {formatPaise(missing)}
                  </button>
                )}
                {missing !== null && missing < 0 && added + missing > 0 && (
                  <button
                    type="button"
                    onClick={() => saveCharge(null, { name: "Discount", qty: 1, paise: missing })}
                    className="min-h-12 rounded-md bg-slip px-4 text-lg font-semibold text-ink"
                  >
                    Take {formatPaise(-missing)} off as a discount
                  </button>
                )}
                {added > 0 && (
                  <button
                    type="button"
                    onClick={() => change({ totalPaise: added })}
                    className="min-h-12 rounded-md border-2 border-white px-4 text-lg font-semibold"
                  >
                    Make the total {formatPaise(added)}
                  </button>
                )}
              </>
            )}
          </div>
          {picture && (
            <details className="mt-2">
              <summary className="min-h-11 cursor-pointer content-center text-folder-soft underline underline-offset-4">
                See the photo
              </summary>
              {/* eslint-disable-next-line @next/next/no-img-element -- a local photo, nothing to optimise */}
              <img
                src={picture.url}
                alt="Your bill, straightened"
                className="max-h-[45dvh] w-full object-contain object-top lg:max-h-none"
              />
            </details>
          )}
        </section>
      </div>
    </main>
  );
}
