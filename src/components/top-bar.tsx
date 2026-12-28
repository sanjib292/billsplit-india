import Link from "next/link";

export function TopBar({ back }: { back: { href: string; label: string } }) {
  return (
    <nav className="flex items-center justify-between gap-4 py-3 text-white">
      <Link href={back.href} className="flex min-h-11 items-center gap-2 pr-2 text-folder-soft">
        <svg viewBox="0 0 12 12" className="size-3" fill="none" aria-hidden="true">
          <path d="M8 1 3 6l5 5" stroke="currentColor" strokeWidth="2" />
        </svg>
        {back.label}
      </Link>
      <Link href="/" className="flex min-h-11 items-center font-semibold">
        BillSplit India
      </Link>
    </nav>
  );
}
