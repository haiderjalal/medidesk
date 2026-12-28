import { HeartPulse } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactElement } from "react";

import { Logo } from "@/components/brand/Logo";
import { IdleSignOut } from "@/components/layout/IdleSignOut";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { PageHeader } from "@/components/layout/PageHeader";
import { StateMessage } from "@/components/shared/StateMessage";
import { listMyPortals } from "@/features/portal/repositories/portal.repository";
import { requirePageUser } from "@/lib/auth/guards";

export const metadata: Metadata = { title: "Patient portal" };

export default async function PortalChooserPage(): Promise<ReactElement> {
  await requirePageUser("/portal");
  const portals = await listMyPortals();
  const [only, second] = portals;
  if (only && !second) redirect(`/portal/${only.account_id}`);
  return (
    <main className="mx-auto max-w-xl space-y-6 p-6 sm:py-16">
      <IdleSignOut />
      <Logo />
      {portals.length === 0 ? <StateMessage icon={HeartPulse} title="No records are linked to your account">Ask your clinic to send you a patient portal link.</StateMessage> : (
        <>
          <PageHeader icon={HeartPulse} title="Whose records?" />
          <ul className="space-y-3">
            {portals.map((portal) => (
              <li key={portal.account_id}>
                <Link href={`/portal/${portal.account_id}`} className="block rounded-2xl border border-line bg-surface p-5 shadow-card transition hover:border-secondary">
                  <span className="block text-base font-bold break-words">{portal.patient_name}</span>
                  <span className="text-muted">{portal.clinic_name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <LogoutButton />
    </main>
  );
}
