"use client";

import { CalendarCheck } from "lucide-react";
import { useCallback, useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { StateMessage } from "@/components/shared/StateMessage";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { SlotPicker } from "@/features/appointments/components/SlotPicker";
import { bookMyAppointmentAction, listMySlotsAction, listPublicSlotsAction, requestBookingAction } from "@/features/onlineBooking/actions/onlineBooking.actions";
import type { PublicDoctor } from "@/features/onlineBooking/repositories/publicDoctor";
import type { SlotRequest } from "@/features/onlineBooking/schemas/onlineBookingSchemas";
import { formatDay, formatTime, getLocalParts } from "@/lib/dates/calendar";

interface OnlineBookingFormProps {
  /** Visitors give a name and phone. In the portal the clinic knows the patient already. */
  bookedBy: { clinicSlug: string } | { accountId: string };
  doctors: PublicDoctor[];
  timezone: string;
  today: string;
}

export function OnlineBookingForm({ bookedBy, doctors, timezone, today }: OnlineBookingFormProps): ReactElement {
  const clinicSlug = "clinicSlug" in bookedBy ? bookedBy.clinicSlug : null;
  const accountId = "accountId" in bookedBy ? bookedBy.accountId : null;
  const [doctorId, setDoctorId] = useState(doctors[0]?.id ?? "");
  const [serviceId, setServiceId] = useState(doctors[0]?.services[0]?.id ?? "");
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const [person, setPerson] = useState({ fullName: "", phone: "", website: "" });
  // The same choices sent twice are one request.
  const [request, setRequest] = useState({ choices: "", key: "" });
  const [version, setVersion] = useState(0);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [doneFor, setDoneFor] = useState<string | null>(null);
  const loadSlots = useCallback(
    (slots: SlotRequest) => (clinicSlug ? listPublicSlotsAction({ clinicSlug, ...slots }) : listMySlotsAction({ accountId, ...slots })),
    [clinicSlug, accountId],
  );
  const doctor = doctors.find(({ id }) => id === doctorId);
  const describe = (instant: string) => `${formatDay(getLocalParts(instant, timezone).day, { weekday: "long", day: "numeric", month: "long" })}, ${formatTime(instant, timezone)}`;

  const submit = async () => {
    if (!startsAt) return;
    const choices = JSON.stringify([doctorId, serviceId, startsAt, person.fullName, person.phone]);
    const requestKey = request.choices === choices ? request.key : crypto.randomUUID();
    setRequest({ choices, key: requestKey });
    setIsPending(true);
    setError(null);
    setFieldErrors({});
    const choice = { doctorId, serviceId, startsAt, requestKey };
    const result = await (clinicSlug ? requestBookingAction({ clinicSlug, ...choice, ...person }) : bookMyAppointmentAction({ accountId, ...choice })).catch(() => null);
    setIsPending(false);
    if (result?.success) return setDoneFor(startsAt);
    setError(result?.message ?? "Could not reach the server. Try again: it will not book twice.");
    if (result?.code === "VALIDATION") setFieldErrors(result.fieldErrors ?? {});
    else if (result) {
      setStartsAt(null);
      setVersion((current) => current + 1);
    }
  };

  if (doneFor) {
    return (
      <StateMessage icon={CalendarCheck} title="Your request was sent">
        You asked for {describe(doneFor)} with {doctor?.name}. It is not confirmed yet. {clinicSlug ? "The clinic will contact you on the number you gave." : "You will see it here once the clinic confirms it."}
      </StateMessage>
    );
  }
  return (
    <form method="post" noValidate className="space-y-6" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Doctor" value={doctorId} onChange={(event) => { setDoctorId(event.target.value); setServiceId(doctors.find(({ id }) => id === event.target.value)?.services[0]?.id ?? ""); setStartsAt(null); }}>
          {doctors.map(({ id, name, specialty }) => <option key={id} value={id}>{specialty ? `${name} (${specialty})` : name}</option>)}
        </SelectField>
        <SelectField label="Service" value={serviceId} onChange={(event) => { setServiceId(event.target.value); setStartsAt(null); }}>
          {doctor?.services.map(({ id, name, minutes }) => <option key={id} value={id}>{name}, {minutes} min</option>)}
        </SelectField>
      </div>
      <SlotPicker loadSlots={loadSlots} doctorId={doctorId} serviceId={serviceId} timezone={timezone} today={today} version={version} value={startsAt} onChange={setStartsAt} emptyText="No free times in these 7 days. Choose a later date (up to 30 days ahead), or call the clinic." />
      {clinicSlug ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Patient's name" autoComplete="name" maxLength={120} error={fieldErrors.fullName?.[0]} value={person.fullName} onChange={(event) => setPerson({ ...person, fullName: event.target.value })} />
          <TextField label="Phone number" type="tel" autoComplete="tel" maxLength={30} hint="The clinic calls this number to confirm." error={fieldErrors.phone?.[0]} value={person.phone} onChange={(event) => setPerson({ ...person, phone: event.target.value })} />
          <div aria-hidden="true" className="absolute -start-[9999px]"><label>Website<input tabIndex={-1} autoComplete="off" value={person.website} onChange={(event) => setPerson({ ...person, website: event.target.value })} /></label></div>
        </div>
      ) : null}
      {error ? <Notice tone="danger">{error}</Notice> : null}
      <Button type="submit" disabled={isPending || !startsAt}>{isPending ? "Sending…" : "Request this time"}</Button>
      <p className="text-xs text-muted">{startsAt ? `You are asking for ${describe(startsAt)}.` : "Choose a time to continue."} All times are clinic time.</p>
    </form>
  );
}
