"use client";

import type { Payee } from "@/lib/live/table";
import { DEMO_UPI_ID, upiIdProblem } from "@/lib/upi";

export function PayeeFields({ payee, onChange }: { payee: Payee; onChange: (payee: Payee) => void }) {
  const problem = upiIdProblem(payee.upiId);
  const isDemo = payee.upiId.trim() === DEMO_UPI_ID;
  return (
    <section aria-label="Where the money goes" className="text-white">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="font-semibold">Your UPI ID</span>
          <input
            id="upi-id"
            value={payee.upiId}
            onChange={(event) => onChange({ ...payee, upiId: event.target.value })}
            aria-invalid={problem !== null}
            aria-describedby="upi-help"
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            inputMode="email"
            placeholder="name@bank"
            className="mt-1 min-h-12 w-full rounded-md bg-slip px-3 text-base text-ink outline-white placeholder:text-ink-soft"
          />
        </label>
        <label className="block">
          <span className="font-semibold">Name your friends will see</span>
          <input
            value={payee.name}
            maxLength={40}
            onChange={(event) => onChange({ ...payee, name: event.target.value })}
            autoComplete="off"
            className="mt-1 min-h-12 w-full rounded-md bg-slip px-3 text-base text-ink outline-white"
          />
        </label>
      </div>
      <p
        id="upi-help"
        className="mt-2 leading-snug text-folder-soft"
        role={problem ? "alert" : undefined}
      >
        {problem ? (
          <strong className="font-semibold text-white">{problem}</strong>
        ) : isDemo ? (
          "This is a demo ID, not a real account, so do not pay it. Type your own to collect for real."
        ) : (
          "Saved on this device. Friends see it when they pay you."
        )}
      </p>
    </section>
  );
}
