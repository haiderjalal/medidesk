"use client";

import type { ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { setClinicEmailsAction, setMyEmailsAction, setPatientEmailsAction } from "@/features/notifications/actions/notification.actions";
import { useActionRunner } from "@/hooks/useActionRunner";

interface EmailSwitchProps {
  target: { kind: "clinic"; clinicId: string } | { kind: "patient"; clinicId: string; patientId: string } | { kind: "me"; accountId: string };
  isOn: boolean;
  isDisabled?: boolean;
}

export function EmailSwitch({ target, isOn, isDisabled = false }: EmailSwitchProps): ReactElement {
  const { run, isPending, error } = useActionRunner();
  const change = () => {
    const enabled = !isOn;
    if (target.kind === "clinic") return setClinicEmailsAction({ clinicId: target.clinicId, enabled });
    if (target.kind === "patient") return setPatientEmailsAction({ clinicId: target.clinicId, patientId: target.patientId, enabled });
    return setMyEmailsAction({ accountId: target.accountId, enabled });
  };
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p>Appointment emails are <strong>{isOn ? "on" : "off"}</strong>.</p>
        <Button variant="outline" disabled={isDisabled || isPending} onClick={() => run(change)}>{isOn ? "Turn off" : "Turn on"}<span className="sr-only"> appointment emails</span></Button>
      </div>
      {error ? <Notice tone="danger">{error}</Notice> : null}
    </div>
  );
}
