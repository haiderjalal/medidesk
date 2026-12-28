import { HeartPulse, MailX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { Button } from "@/components/ui/button";
import { AcceptPortalForm } from "@/features/portal/components/AcceptPortalForm";
import { findPortalInvitation } from "@/features/portal/repositories/portal.repository";
import { portalTokenSchema } from "@/features/portal/schemas/portalSchemas";
import { getAuthenticatedUser, requirePageUser } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";

export const metadata: Metadata = { title: "Patient portal invitation", referrer: "no-referrer" };

export default async function PatientInvitePage({ params }: { params: Promise<{ token: string }> }): Promise<ReactElement> {
  const parsed = portalTokenSchema.safeParse(await params);
  const user = await getAuthenticatedUser();
  if (parsed.success && !user) {
    const next = encodeURIComponent(`/patient-invite/${parsed.data.token}`);
    return (
      <AuthCard icon={HeartPulse} title="Your clinic has invited you" description="See your appointments, and the records your clinic shares with you. First create your own account.">
        <div className="space-y-3">
          <Button asChild className="w-full"><Link href={`/register?next=${next}`}>Create an account</Link></Button>
          <Button asChild variant="outline" className="w-full"><Link href={`/login?next=${next}`}>Sign in</Link></Button>
        </div>
      </AuthCard>
    );
  }
  if (parsed.success) await requirePageUser(`/patient-invite/${parsed.data.token}`);
  const invitation = parsed.success ? await findPortalInvitation(parsed.data.token) : null;
  if (!parsed.success || !invitation) {
    return (
      <AuthCard icon={MailX} title="Invitation not available" description={new AppError("PORTAL_INVITATION_INVALID").message}>
        {user ? <p>You are signed in as {user.email}. <LogoutButton /></p> : null}
      </AuthCard>
    );
  }
  return (
    <AuthCard icon={HeartPulse} title={invitation.clinic_name} description="To protect the patient's records, please confirm one detail the clinic has.">
      <AcceptPortalForm token={parsed.data.token} canUseBirthDate={invitation.can_use_birth_date} canUsePhone={invitation.can_use_phone} />
    </AuthCard>
  );
}
