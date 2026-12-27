import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { connection } from "next/server";
import type { ReactElement, ReactNode } from "react";

import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: { default: "MediDesk", template: "%s | MediDesk" },
  description: "One intelligent workspace for modern healthcare.",
  robots: { index: false, follow: false },
};

export default async function RootLayout({ children }: { children: ReactNode }): Promise<ReactElement> {
  // The CSP nonce is per request, so no page may be prerendered.
  await connection();
  return (
    <html lang="en" dir="ltr" className={`${inter.variable} ${jakarta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
