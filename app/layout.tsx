import type { Metadata } from "next";
import { Manrope, Geist } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";

const geist = Geist({subsets:['latin'],variable:'--font-sans'});

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope"
});

export const metadata: Metadata = {
  title: "Stripe Suspension Predictor | Prevent Processor Shutdowns",
  description:
    "Detect Stripe and PayPal account risk early. Monitor dispute spikes, refund behavior, and transaction anomalies before account suspension hits your cash flow.",
  openGraph: {
    title: "Stripe Suspension Predictor",
    description:
      "Early warning analytics for Stripe and PayPal suspension risk. Act before your account gets frozen.",
    type: "website"
  },
  alternates: {
    canonical: "/"
  },
  robots: {
    index: true,
    follow: true
  }
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={cn("font-sans", geist.variable)}>
      <body>{children}</body>
    </html>
  );
}
