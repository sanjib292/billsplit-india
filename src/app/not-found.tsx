import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center px-5 py-10">
      <section className="slip px-6 pt-8">
        <h1 className="text-2xl leading-tight font-bold">There is no bill at this address</h1>
        <p className="mt-2 text-lg leading-snug text-ink-soft">
          Read a photo of yours, or pick one of the sample bills.
        </p>
        <Link
          href="/"
          className="mt-6 grid min-h-12 place-items-center rounded-md bg-folder px-4 font-semibold text-white"
        >
          See all bills
        </Link>
      </section>
    </main>
  );
}
