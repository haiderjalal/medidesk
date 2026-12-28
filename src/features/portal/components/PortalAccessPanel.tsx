"use client";

import { useState, type ReactElement } from "react";

import { ConfirmationDialog } from "@/components/shared/ConfirmationDialog";
import { CopyLink } from "@/components/shared/CopyLink";
import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/field";
import { invitePatientAction, removePortalAccountAction, revokePortalInvitationAction } from "@/features/portal/actions/portal.actions";
import type { PortalAccess } from "@/features/portal/repositories/portalAccess.repository";
import { invitePatientSchema, RELATIONSHIP_LABELS, RELATIONSHIPS } from "@/features/portal/schemas/portalSchemas";
import { useActionForm } from "@/hooks/useActionForm";
import { useActionRunner } from "@/hooks/useActionRunner";
import { formatDate } from "@/lib/dates/format";

interface PortalAccessPanelProps {
  clinicId: string;
  patientId: string;
  timezone: string;
  access: PortalAccess;
  canInvite: boolean;
  canRemove: boolean;
}

export function PortalAccessPanel({ clinicId, patientId, timezone, access, canInvite, canRemove }: PortalAccessPanelProps): ReactElement {
  const [link, setLink] = useState<string | null>(null);
  const [removing, setRemoving] = useState<PortalAccess["accounts"][number] | null>(null);
  const { run, isPending, error } = useActionRunner();
  const { form, submit, isPending: isInviting, formError } = useActionForm({
    schema: invitePatientSchema,
    defaultValues: { clinicId, patientId, relationship: "self" },
    action: invitePatientAction,
    onSuccess: (data) => setLink(data.link),
  });
  const { invitation } = access;
  return (
    <div className="space-y-4">
      {access.accounts.length === 0 ? <p className="text-muted">Nobody can see this patient&apos;s portal yet.</p> : (
        <ul className="divide-y divide-line">
          {access.accounts.map((account) => (
            <li key={account.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0">
                <p className="font-medium break-words">{account.name}</p>
                <p className="text-xs break-all text-muted">{RELATIONSHIP_LABELS[account.relationship]}, {account.email}. Since {formatDate(account.verified_at, timezone)}</p>
              </div>
              {canRemove ? <Button variant="outline" onClick={() => setRemoving(account)}>Remove access</Button> : null}
            </li>
          ))}
        </ul>
      )}
      {link ? (
        <Notice tone="success">
          <p>Send this link to them yourself, for example on WhatsApp. It is shown only once and works for 7 days. They will be asked for the patient&apos;s birth date or phone number.</p>
          <CopyLink link={link} />
        </Notice>
      ) : null}
      {invitation ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-background px-4 py-3">
          <p>An invitation is waiting until {formatDate(invitation.expires_at, timezone)}.</p>
          {canRemove ? <Button variant="ghost" disabled={isPending} onClick={() => run(() => revokePortalInvitationAction({ clinicId, invitationId: invitation.id }), () => setLink(null))}>Withdraw</Button> : null}
        </div>
      ) : null}
      {canInvite ? (
        <form method="post" onSubmit={submit} noValidate className="flex flex-wrap items-end gap-3">
          <div className="min-w-48 flex-1"><SelectField label="Who will use it?" {...form.register("relationship")}>{RELATIONSHIPS.map((value) => <option key={value} value={value}>{RELATIONSHIP_LABELS[value]}</option>)}</SelectField></div>
          <Button type="submit" variant="outline" disabled={isInviting}>{isInviting ? "Creating…" : invitation ? "Create a new link" : "Create link"}</Button>
        </form>
      ) : null}
      {formError ?? error ? <Notice tone="danger">{formError ?? error}</Notice> : null}
      <ConfirmationDialog
        open={removing !== null}
        onOpenChange={(open) => { if (!open) setRemoving(null); }}
        title={`Remove access for ${removing?.name ?? ""}?`}
        description="They can no longer see this patient's appointments or shared records. You can invite them again later."
        confirmLabel="Remove access"
        dismissLabel="Go back"
        isPending={isPending}
        onConfirm={() => {
          const account = removing;
          if (account) run(async () => { const result = await removePortalAccountAction({ clinicId, accountId: account.id }); setRemoving(null); return result; });
        }}
      />
    </div>
  );
}
