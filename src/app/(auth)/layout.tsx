import type { ReactElement, ReactNode } from "react";

import { CareConstellation, HeartbeatLine } from "@/components/brand/CareConstellation";
import { Logo } from "@/components/brand/Logo";
import { MedicalFloatingBackground } from "@/components/brand/MedicalFloatingBackground";

export default function AuthLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <div className="relative isolate hidden h-dvh flex-col justify-between gap-6 overflow-hidden bg-hero p-10 text-white lg:sticky lg:top-0 lg:flex xl:p-14">
        <MedicalFloatingBackground variant="auth" colorTheme="light" />
        <Logo tone="light" />
        <div className="min-h-0 [@media(max-height:760px)]:hidden"><CareConstellation /></div>
        <div className="space-y-4">
          <HeartbeatLine className="h-12 w-full text-mint/80" />
          <p className="max-w-lg font-heading text-4xl leading-tight font-extrabold tracking-tight text-balance xl:text-5xl">Healthcare management, beautifully simplified.</p>
          <p className="max-w-md text-base text-white/85">One intelligent workspace for modern healthcare, whatever your specialty.</p>
        </div>
      </div>
      <main className="relative isolate flex min-h-dvh flex-col justify-center overflow-hidden bg-sky px-4 py-10">
        <MedicalFloatingBackground variant="onboarding" density={8} />
        <div className="mx-auto w-full max-w-md space-y-6">
          <div className="flex justify-center lg:hidden"><Logo /></div>
          {children}
        </div>
      </main>
    </div>
  );
}
