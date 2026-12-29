import Link from "next/link";
import type { ReactElement, ReactNode } from "react";

import { CareConstellation } from "@/components/brand/CareConstellation";
import { Logo } from "@/components/brand/Logo";
import { MedicalFloatingBackground } from "@/components/brand/MedicalFloatingBackground";
import { StrandCross } from "@/components/brand/strands/StrandCross";

export default function AuthLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <header className="relative isolate hidden h-dvh flex-col justify-between overflow-hidden bg-stage p-10 text-white [container-type:size] lg:sticky lg:top-0 lg:flex xl:p-14">
        <div className="absolute inset-0 -z-10 [@media(max-height:760px)]:hidden">
          <StrandCross className="absolute inset-0 size-full" />
          <div className="absolute top-[36%] left-1/2 size-[64cqmin] -translate-x-1/2 -translate-y-1/2"><CareConstellation /></div>
        </div>
        <Link href="/" aria-label="MediDesk home" className="self-start rounded-xl"><Logo tone="light" /></Link>
        <div className="space-y-4">
          <p className="max-w-lg font-heading text-4xl leading-tight font-extrabold tracking-tight text-balance xl:text-5xl">Healthcare management, beautifully simplified.</p>
          <p className="max-w-md text-base text-white/85">One intelligent workspace for modern healthcare, whatever your specialty.</p>
        </div>
      </header>
      <main className="relative isolate flex min-h-dvh flex-col justify-center overflow-hidden bg-sky px-4 py-10">
        <MedicalFloatingBackground variant="onboarding" density={8} />
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="flex justify-center lg:hidden"><Link href="/" aria-label="MediDesk home" className="rounded-xl"><Logo /></Link></div>
          {children}
        </div>
      </main>
    </div>
  );
}
