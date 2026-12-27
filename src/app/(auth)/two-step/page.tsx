import { Smartphone } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { CodeForm } from "@/features/authentication/components/CodeForm";
import { listAuthenticators } from "@/features/authentication/services/twoStep.service";
import { getAuthenticatedUser } from "@/lib/auth/guards";
import { formatDate } from "@/lib/dates/format";
import { firstValue, type SearchParams } from "@/lib/searchParams";
import { safeRedirectPath } from "@/lib/security/safeRedirect";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default async function TwoStepPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  const user = await getAuthenticatedUser();
  if (!user) redirect("/login");
  const next = safeRedirectPath(firstValue((await searchParams).next)) ?? "/start";
  if (!user.hasAuthenticator || user.isSecondStepDone) redirect(next);
  const authenticators = await listAuthenticators();
  return (
    <>
      <IdleSignOut />
      <AuthCard icon={Smartphone} title="Enter your code" description="Open your authenticator app to find it.">
        <CodeForm
          authenticators={authenticators.map(({ id, createdAt }, index) => ({ id, label: `Authenticator ${index + 1}, added ${formatDate(createdAt, DEFAULT_TIMEZONE)}` }))}
          next={next}
          submitLabel="Continue"
        />
      </AuthCard>
      <div className="text-center text-muted">Lost your phone? Contact MediDesk support. <LogoutButton /></div>
    </>
  );
}
