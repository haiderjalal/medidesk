import { MonitorSmartphone, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { Notice } from "@/components/shared/Notice";
import { DEFAULT_TIMEZONE } from "@/config/defaults";
import { AuthenticatorSetup } from "@/features/authentication/components/AuthenticatorSetup";
import { RemoveAuthenticatorButton } from "@/features/authentication/components/RemoveAuthenticatorButton";
import { SignOutOthersButton } from "@/features/authentication/components/SignOutOthersButton";
import { describeDevice } from "@/features/authentication/describeDevice";
import { listSessions } from "@/features/authentication/services/session.service";
import { listAuthenticators } from "@/features/authentication/services/twoStep.service";
import { requirePageUser } from "@/lib/auth/guards";
import { formatDate, formatDateTime } from "@/lib/dates/format";
import type { SearchParams } from "@/lib/searchParams";

export const metadata: Metadata = { title: "Account security" };

export default async function AccountSecurityPage({ searchParams }: { searchParams: SearchParams }): Promise<ReactElement> {
  await requirePageUser("/account/security");
  const [params, authenticators, sessions] = await Promise.all([searchParams, listAuthenticators(), listSessions()]);
  const isOn = authenticators.length > 0;
  return (
    <>
      <IdleSignOut />
      <AuthCard icon={ShieldCheck} title="Two-step sign-in" description="Asks for a code from your phone as well as your password.">
        <div className="space-y-5">
          {params.required && !isOn ? <Notice tone="warning">Platform administrators must turn this on before continuing.</Notice> : null}
          {params.saved && isOn ? <Notice tone="success">Authenticator added.</Notice> : null}
          {isOn ? (
            <>
              <ul className="divide-y divide-line">
                {authenticators.map(({ id, createdAt }, index) => (
                  <li key={id} className="flex items-center justify-between gap-3 py-3">
                    <div>
                      <p className="font-medium">Authenticator {index + 1}</p>
                      <p className="text-xs text-muted">Added {formatDate(createdAt, DEFAULT_TIMEZONE)}</p>
                    </div>
                    <RemoveAuthenticatorButton factorId={id} isLast={authenticators.length === 1} />
                  </li>
                ))}
              </ul>
              {authenticators.length === 1 ? <p className="text-muted">Add a second device as a backup, in case you lose this one.</p> : null}
            </>
          ) : null}
          <AuthenticatorSetup key={authenticators.length} isFirst={!isOn} />
        </div>
      </AuthCard>
      <AuthCard
        heading="h2"
        icon={MonitorSmartphone}
        title="Signed-in devices"
        footer={
          <Link className="link" href="/start">
            Back to your workspace
          </Link>
        }
      >
        <ul className="divide-y divide-line">
          {sessions.map((session) => (
            <li key={session.id} className="py-3">
              <p className="font-medium">
                {describeDevice(session.user_agent)}
                {session.is_current ? " (this device)" : ""}
              </p>
              <p className="text-xs text-muted">Signed in {formatDateTime(session.signed_in_at, DEFAULT_TIMEZONE)}</p>
            </li>
          ))}
        </ul>
        {sessions.some((session) => !session.is_current) ? (
          <div className="mt-4">
            <SignOutOthersButton />
          </div>
        ) : null}
      </AuthCard>
    </>
  );
}
