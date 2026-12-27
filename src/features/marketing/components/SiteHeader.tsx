import Link from "next/link";
import type { ReactElement } from "react";

import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";

const LINK = "rounded-lg px-3 py-2.5 font-medium text-white/85 transition-colors hover:text-white focus-visible:outline-white";

export function SiteHeader(): ReactElement {
  return (
    <header className="fixed inset-x-0 top-0 z-20 bg-stage/80 text-white backdrop-blur-md">
      <div className="flex h-16 items-center justify-between gap-2 px-4 sm:px-10 lg:px-[6%]">
        <Link href="/" aria-label="MediDesk home" className="rounded-xl focus-visible:outline-white"><Logo tone="light" /></Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <a className={`${LINK} hidden md:block`} href="#features">What it does</a>
          <a className={`${LINK} hidden md:block`} href="#start">Getting started</a>
          <Link className={LINK} href="/login">Sign in</Link>
          <Button asChild variant="inverse" className="hidden focus-visible:outline-white sm:inline-flex"><Link href="/register">Create your clinic</Link></Button>
        </nav>
      </div>
    </header>
  );
}
