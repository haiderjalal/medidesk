import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { connection } from "next/server";
import type { ReactElement, ReactNode } from "react";

import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "MediDesk", template: "%s | MediDesk" },
  description: "Clinic management for private practices.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }): Promise<ReactElement> {
  // The CSP nonce is per request, so no page may be prerendered.
  await connection();
  return (
    <html lang="en" dir="ltr" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}
