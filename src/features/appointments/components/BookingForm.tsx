"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { bookAppointmentAction, listOpenSlotsAction } from "@/features/appointments/actions/appointment.actions";
import { SlotPicker } from "@/features/appointments/components/SlotPicker";
import type { BookingResult } from "@/features/appointments/services/booking.service";
import { PatientPicker, type PickedPatient } from "@/features/patients/components/PatientPicker";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";

export interface BookableDoctor {
  id: string;
  name: string;
  services: { id: string; label: string }[];
}

interface BookingFormProps {
  clinicId: string;
  timezone: string;
  today: string;
  doctors: BookableDoctor[];
  initialPatient: PickedPatient | null;
  initialDoctorId?: string;
  initialDay?: string;
}

const REPEAT_OPTIONS = [["0", "Does not repeat"], ["1", "Every week"], ["2", "Every 2 weeks"], ["4", "Every 4 weeks"]] as const;

export function BookingForm({ clinicId, timezone, today, doctors, initialPatient, initialDoctorId, initialDay }: BookingFormProps): ReactElement {
  const router = useRouter();
  const firstDoctor = doctors.find(({ id }) => id === initialDoctorId) ?? doctors[0];
  const [patient, setPatient] = useState(initialPatient);
  const [doctorId, setDoctorId] = useState(firstDoctor?.id ?? "");
  const [serviceId, setServiceId] = useState(firstDoctor?.services[0]?.id ?? "");
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [everyWeeks, setEveryWeeks] = useState("0");
  const [occurrences, setOccurrences] = useState("4");
  const [note, setNote] = useState("");
  // Sending the same choices twice books once. Different choices are a new request.
  const [request, setRequest] = useState({ choices: "", key: "" });
  const [version, setVersion] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [series, setSeries] = useState<Extract<BookingResult, { kind: "series" }>["occurrences"] | null>(null);
  const loadSlots = useCallback((slots: { doctorId: string; serviceId: string; from: string }) => listOpenSlotsAction({ clinicId, ...slots, ignoreAppointmentId: null }), [clinicId]);
  const doctor = doctors.find(({ id }) => id === doctorId);
  const count = Number(occurrences);
  const isRepeatValid = everyWeeks === "0" || (Number.isInteger(count) && count >= 2 && count <= 26);

  const submit = async () => {
    if (!patient || !startsAt) return;
    const choices = JSON.stringify([patient.id, doctorId, serviceId, startsAt, everyWeeks, occurrences]);
    const key = request.choices === choices ? request.key : crypto.randomUUID();
    setRequest({ choices, key });
    setIsPending(true);
    setError(null);
    const result = await bookAppointmentAction({
      clinicId, patientId: patient.id, doctorId, serviceId, startsAt, note, requestKey: key,
      repeat: everyWeeks === "0" ? null : { everyWeeks: Number(everyWeeks), occurrences: count },
    }).catch(() => null);
    setIsPending(false);
    if (!result?.success) {
      setError(result?.message ?? "Could not reach the server. Try again: it will not book twice.");
      if (result) {
        setStartsAt(null);
        setVersion((current) => current + 1);
      }
      return;
    }
    if (result.data.kind === "single") router.push(`/app/appointments/${result.data.appointmentId}`);
    else setSeries(result.data.occurrences);
  };

  if (series) {
    const failed = series.filter(({ problem }) => problem).length;
    return (
      <div className="space-y-4">
        <Notice tone={failed ? "warning" : "success"}>{failed ? `${series.length - failed} of ${series.length} booked. Please book the others separately.` : `All ${series.length} appointments are booked.`}</Notice>
        <ul className="divide-y divide-line">
          {series.map((item) => (
            <li key={item.startsAt} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <p className="font-medium">{formatDay(getLocalParts(item.startsAt, timezone).day)}, {formatTime(item.startsAt, timezone)}</p>
                {item.problem ? <p className="text-danger-text">{item.problem}</p> : null}
              </div>
              {item.appointmentId ? <Link className="link" href={`/app/appointments/${item.appointmentId}`}>View</Link> : <StatusBadge tone="danger" label="Not booked" />}
            </li>
          ))}
        </ul>
        <Button asChild variant="outline"><Link href="/app/appointments">Go to appointments</Link></Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PatientPicker clinicId={clinicId} value={patient} onChange={setPatient} />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Doctor" value={doctorId} onChange={(event) => { setDoctorId(event.target.value); setServiceId(doctors.find(({ id }) => id === event.target.value)?.services[0]?.id ?? ""); setStartsAt(null); }}>
          {doctors.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </SelectField>
        <SelectField label="Service" value={serviceId} onChange={(event) => { setServiceId(event.target.value); setStartsAt(null); }}>
          {doctor?.services.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </SelectField>
      </div>
      <SlotPicker loadSlots={loadSlots} doctorId={doctorId} serviceId={serviceId} timezone={timezone} today={today} initialDay={initialDay} version={version} value={startsAt} onChange={setStartsAt} />
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField label="Repeat" value={everyWeeks} onChange={(event) => setEveryWeeks(event.target.value)}>
          {REPEAT_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </SelectField>
        {everyWeeks === "0" ? null : <TextField label="How many visits" type="number" min={2} max={26} value={occurrences} error={isRepeatValid ? undefined : "Enter between 2 and 26."} onChange={(event) => setOccurrences(event.target.value)} />}
      </div>
      <TextField label="Note for reception (optional)" autoComplete="off" maxLength={300} hint="Not for medical details: everyone who can see appointments can read it." value={note} onChange={(event) => setNote(event.target.value)} />
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button disabled={isPending || !patient || !startsAt || !isRepeatValid} onClick={() => void submit()}>{isPending ? "Booking…" : "Book appointment"}</Button>
      {!patient || !startsAt ? <p className="text-xs text-muted">Choose a patient and a time to continue.</p> : null}
    </div>
  );
}
