import type { Metadata, Viewport } from "next";
import { Anek_Latin, Spline_Sans_Mono } from "next/font/google";
import { EarlyTaps } from "@/components/early-taps";
import "./globals.css";

const anek = Anek_Latin({
  variable: "--font-anek",
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
});
const slip = Spline_Sans_Mono({ variable: "--font-slip", subsets: ["latin"] });

const description =
  "Paid the restaurant bill for everyone? Split it by who ate what and collect each share by UPI.";

export const metadata: Metadata = {
  metadataBase: new URL("https://billsplit-india.amplify.app"),
  title: { default: "BillSplit India", template: "%s | BillSplit India" },
  description,
  openGraph: { type: "website", siteName: "BillSplit India", locale: "en_IN", description },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#5a0f24" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-IN" className={`${anek.variable} ${slip.variable} antialiased`}>
      <body className="min-h-dvh font-sans">
        <EarlyTaps />
        {children}
      </body>
    </html>
  );
}
