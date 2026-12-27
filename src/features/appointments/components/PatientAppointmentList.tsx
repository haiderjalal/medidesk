import type { ReactElement } from "react";

import { AppointmentRow } from "@/features/appointments/components/AppointmentRow";
import type { Appointment } from "@/features/appointments/repositories/appointment.repository";

interface PatientAppointmentListProps {
  appointments: Appointment[];
  names: ReadonlyMap<string, string>;
  timezone: string;
}

export function PatientAppointmentList({ appointments, names, timezone }: PatientAppointmentListProps): ReactElement {
  if (appointments.length === 0) return <p className="text-muted">No appointments here.</p>;
  return (
    <ul className="divide-y divide-line">
      {appointments.map((appointment) => <li key={appointment.id}><AppointmentRow appointment={appointment} doctorName={names.get(appointment.doctor_id) ?? "Former doctor"} timezone={timezone} showDate /></li>)}
    </ul>
  );
}
