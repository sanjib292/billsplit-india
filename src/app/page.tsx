import { BillFolder } from "@/components/bill-folder";

export default function Home() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md content-center gap-8 px-5 py-8 lg:max-w-5xl lg:grid-cols-[1fr_26rem] lg:items-center lg:gap-16">
      <header className="text-white">
        <p className="text-lg font-semibold">BillSplit India</p>
        <h1 className="mt-4 text-[2.1rem] leading-[1.05] font-bold tracking-tight text-balance lg:text-[3.25rem]">
          <span className="block">You paid for the table.</span>{" "}
          <span className="block">You should not have to chase the table.</span>
        </h1>
        <p className="mt-4 max-w-prose text-lg leading-snug text-folder-soft lg:text-xl">
          Pick a bill, tap who had what, and everyone gets a UPI QR for exactly their share.
        </p>
      </header>
      <BillFolder />
    </main>
  );
}
