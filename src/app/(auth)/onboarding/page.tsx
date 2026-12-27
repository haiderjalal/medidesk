import type { Metadata } from "next";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { OnboardingForm } from "@/features/clinics/components/OnboardingForm";
import { OnboardingSteps } from "@/features/clinics/components/OnboardingSteps";
import { requirePageUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Set up your clinic" };

export default async function OnboardingPage(): Promise<ReactElement> {
  const user = await requirePageUser();
  return (
    <>
      <IdleSignOut />
      <AuthCard title="Set up your clinic" description="Joining an existing clinic? Open the invitation link they sent you instead.">
        <div className="space-y-6">
          <OnboardingSteps />
          <OnboardingForm />
        </div>
      </AuthCard>
      <div className="text-center text-muted">Signed in as {user.email} <LogoutButton /></div>
    </>
  );
}
