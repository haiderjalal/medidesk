import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactElement, ReactNode } from "react";

import { DashboardPreview } from "@/features/marketing/components/DashboardPreview";
import { HomeActions, HomeSections, SiteFooter } from "@/features/marketing/components/HomeSections";
import { ScrollStory } from "@/features/marketing/components/ScrollStory";
import { SiteHeader } from "@/features/marketing/components/SiteHeader";
import { getAuthenticatedUser } from "@/lib/auth/guards";
import { getEnv } from "@/lib/env";

const TITLE = "MediDesk | Clinic management for private clinics in Pakistan";
const DESCRIPTION = "One secure workspace for your clinic's team, branches and specialties. Give everyone their own access and keep each clinic's records separate.";

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(getEnv().SITE_URL),
    title: { absolute: TITLE },
    description: DESCRIPTION,
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: { type: "website", siteName: "MediDesk", title: TITLE, description: DESCRIPTION, url: "/" },
    twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
  };
}

function Scene({ title, children }: { title: string; children: ReactNode }): ReactElement {
  return (
    <>
      <h2 className="text-3xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl xl:text-6xl">{title}</h2>
      <p className="mt-4 text-base text-pretty text-white/85 sm:mt-5 sm:text-lg">{children}</p>
    </>
  );
}

export default async function HomePage(): Promise<ReactElement> {
  if (await getAuthenticatedUser()) redirect("/start");
  return (
    <div className="dark-page bg-stage text-white">
      <SiteHeader />
      <main>
        <ScrollStory
          scenes={[
            <div key="start">
              <h1 className="text-[2.6rem] leading-none font-extrabold tracking-tight text-balance sm:text-6xl xl:text-7xl">Every thread of your clinic, in one place.</h1>
              <p className="mt-5 max-w-xl text-base text-pretty text-white/85 sm:text-lg">MediDesk is the workspace for independent doctors and private clinics in Pakistan.</p>
              <HomeActions className="mt-7" />
            </div>,
            <Scene key="team" title="One team, one rhythm.">Owners, doctors, reception and billing each get their own sign-in, and see only what their work needs.</Scene>,
            <Scene key="specialties" title="Built around your specialty.">From general medicine to dentistry, cardiology and physiotherapy. Choose one, or as many as your clinic offers.</Scene>,
            <Scene key="privacy" title="Your clinic stays yours.">Clinics never mix. The database itself keeps every clinic&apos;s records separate, not just the screens.</Scene>,
            <Scene key="dashboard" title="It all comes together here.">Your team, branches and setup, the moment you sign in.</Scene>,
          ]}
          dashboard={<DashboardPreview />}
        />
        <HomeSections />
      </main>
      <SiteFooter />
    </div>
  );
}
