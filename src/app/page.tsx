const steps = [
  "Photo of the bill",
  "Tap who had what",
  "Tax and tip, split fairly",
  "UPI QR for each person",
  "See who has settled",
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <section className="slip bg-slip px-6 pt-8">
        <h1 className="text-4xl leading-none font-bold tracking-tight">BillSplit India</h1>
        <p className="mt-3 text-lg leading-snug text-ink-soft">
          You paid for the table. You should not have to chase the table.
        </p>

        <ol className="mt-7 border-y border-dashed border-ink/30 py-4 font-mono text-sm">
          {steps.map((step) => (
            <li key={step} className="flex justify-between gap-4 py-1.5">
              <span>{step}</span>
              <span className="shrink-0 text-ink-soft">in build</span>
            </li>
          ))}
        </ol>

        <p className="mt-5 font-medium text-saunf">
          The kitchen is open. Sample bills are served first.
        </p>
      </section>
    </main>
  );
}
