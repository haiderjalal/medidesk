import { MailOpen, MailX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactElement } from "react";

import { AuthCard } from "@/components/layout/AuthCard";
import { LogoutButton } from "@/components/layout/LogoutButton";
import { Button } from "@/components/ui/button";
import { AcceptInvitationButton } from "@/features/staff/components/AcceptInvitationButton";
import { findInvitation } from "@/features/staff/repositories/staff.repository";
import { invitationTokenSchema } from "@/features/staff/schemas/staffSchemas";
import { getAuthenticatedUser, requirePageUser } from "@/lib/auth/guards";
import { AppError } from "@/lib/errors";

export const metadata: Metadata = { title: "Clinic invitation" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }): Promise<ReactElement> {
  const parsed = invitationTokenSchema.safeParse(await params);
  const user = await getAuthenticatedUser();
  if (parsed.success && !user) {
    const next = encodeURIComponent(`/invite/${parsed.data.token}`);
    return (
      <AuthCard icon={MailOpen} title="You have been invited to a clinic" description="Use the email address the invitation was made for.">
        <div className="space-y-3">
          <Button asChild className="w-full"><Link href={`/register?next=${next}`}>Create an account</Link></Button>
          <Button asChild variant="outline" className="w-full"><Link href={`/login?next=${next}`}>Sign in</Link></Button>
        </div>
      </AuthCard>
    );
  }
  if (parsed.success) await requirePageUser(`/invite/${parsed.data.token}`);
  const invitation = parsed.success ? await findInvitation(parsed.data.token) : null;
  if (!parsed.success || !invitation) {
    return (
      <AuthCard icon={MailX} title="Invitation not available" description={new AppError("INVITATION_INVALID").message}>
        {user ? <p>You are signed in as {user.email}. <LogoutButton /></p> : null}
      </AuthCard>
    );
  }
  return (
    <AuthCard icon={MailOpen} title={`Join ${invitation.clinicName}`} description={`Your role will be: ${invitation.roleName}.`}>
      <AcceptInvitationButton token={parsed.data.token} />
    </AuthCard>
  );
}
