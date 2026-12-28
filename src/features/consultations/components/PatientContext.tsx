import { HeartPulse, Pill, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";

import { StatusBadge } from "@/components/shared/StatusBadge";
import { Card } from "@/components/ui/card";
import { SEVERITY_LABELS } from "@/features/patients/labels";
import type { MedicalBackground } from "@/features/patients/repositories/medical.repository";

const isActive = ({ status }: { status: string }) => status === "active";

/** What to know before treating someone. Allergies always come first. */
export function PatientContext({ patientId, background }: { patientId: string; background: MedicalBackground }): ReactElement {
  const allergies = background.allergies.filter(isActive);
  const medications = background.medications.filter(isActive);
  const history = background.history.filter(isActive);
  return (
    <>
      <Card title="Allergies" icon={TriangleAlert} accent="var(--color-danger)" action={<Link className="link py-1" href={`/app/patients/${patientId}/history`}>Update</Link>}>
        {allergies.length === 0 ? <p className="text-muted">None recorded. Ask the patient: this does not mean there are none.</p> : (
          <ul className="space-y-3">
            {allergies.map((allergy) => (
              <li key={allergy.id}>
                <p className="flex flex-wrap items-center gap-2 font-semibold break-words">{allergy.substance}<StatusBadge tone={allergy.severity === "severe" ? "danger" : "warning"} label={SEVERITY_LABELS[allergy.severity]} /></p>
                {allergy.reaction ? <p className="break-words text-muted">{allergy.reaction}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Current medicines" icon={Pill} accent="var(--color-teal)">
        {medications.length === 0 ? <p className="text-muted">None recorded.</p> : (
          <ul className="space-y-2">{medications.map(({ id, name, dosage }) => <li key={id} className="break-words"><span className="font-semibold">{name}</span>{dosage ? <span className="text-muted">, {dosage}</span> : null}</li>)}</ul>
        )}
      </Card>
      {history.length > 0 ? (
        <Card title="Medical history" icon={HeartPulse} accent="var(--color-coral)">
          <ul className="space-y-2">{history.map(({ id, description, onset }) => <li key={id} className="break-words">{description}{onset ? <span className="text-muted">, since {onset}</span> : null}</li>)}</ul>
        </Card>
      ) : null}
    </>
  );
}
