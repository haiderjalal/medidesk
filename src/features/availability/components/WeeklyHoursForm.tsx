"use client";

import { Plus, Trash2 } from "lucide-react";
import { useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { Button } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/field";
import { saveDoctorHoursAction } from "@/features/availability/actions/availability.actions";
import { hoursRowSchema, type HoursRow } from "@/features/availability/schemas/availabilitySchemas";
import { useActionRunner } from "@/hooks/useActionRunner";

/** Weeks start on Monday; the number is the weekday, with Sunday as 0. */
const DAYS = [["Monday", 1], ["Tuesday", 2], ["Wednesday", 3], ["Thursday", 4], ["Friday", 5], ["Saturday", 6], ["Sunday", 0]] as const;

/** Phones open their own time picker on tap, so the small clock only takes space there. */
const TIME_INPUT = "px-2.5 max-sm:[&::-webkit-calendar-picker-indicator]:hidden sm:w-34 sm:px-3.5";

interface WeeklyHoursFormProps {
  clinicId: string;
  doctorId: string;
  hours: HoursRow[];
  locations: { id: string; name: string }[];
}

export function WeeklyHoursForm({ clinicId, doctorId, hours, locations }: WeeklyHoursFormProps): ReactElement {
  const [rows, setRows] = useState(() => hours.map((row, key) => ({ key, row })));
  const [nextKey, setNextKey] = useState(hours.length);
  const [isSaved, setIsSaved] = useState(false);
  const { run, isPending, error } = useActionRunner();
  const errors = new Map(rows.map(({ key, row }) => [key, hoursRowSchema.safeParse(row).error?.issues[0]?.message]));
  const hasErrors = [...errors.values()].some(Boolean);

  const edit = (next: typeof rows) => {
    setRows(next);
    setIsSaved(false);
  };
  const change = (key: number, values: Partial<HoursRow>) => edit(rows.map((item) => (item.key === key ? { key, row: { ...item.row, ...values } } : item)));
  const add = (weekday: number) => {
    const isFirst = !rows.some(({ row }) => row.weekday === weekday);
    edit([...rows, { key: nextKey, row: { weekday, start: isFirst ? "09:00" : "17:00", end: isFirst ? "13:00" : "21:00", locationId: locations.length === 1 ? locations[0]!.id : null } }]);
    setNextKey(nextKey + 1);
  };

  return (
    <div className="space-y-5">
      {error ? <Notice tone="danger">{error}</Notice> : null}
      {isSaved && !error ? <Notice tone="success">Working hours saved.</Notice> : null}
      <ul className="divide-y divide-line">
        {DAYS.map(([name, weekday]) => {
          const dayRows = rows.filter(({ row }) => row.weekday === weekday);
          return (
            <li key={name} className="grid gap-3 py-4 sm:grid-cols-[7rem_1fr_auto]">
              <p className="pt-1 font-semibold">{name}</p>
              <div className="space-y-3">
                {dayRows.length === 0 ? <p className="pt-1 text-muted">Not working</p> : null}
                {dayRows.map(({ key, row }, index) => (
                  <div key={key} role="group" aria-label={`${name}, period ${index + 1}`} className="grid grid-cols-[1fr_1fr_auto] items-end gap-1.5 sm:flex sm:flex-wrap sm:gap-3">
                    <TextField label="From" type="time" className={TIME_INPUT} value={row.start} onChange={(event) => change(key, { start: event.target.value })} />
                    <TextField label="To" type="time" className={TIME_INPUT} value={row.end} onChange={(event) => change(key, { end: event.target.value })} />
                    {locations.length > 1 ? (
                      <div className="max-sm:order-1 max-sm:col-span-3"><SelectField label="Location" value={row.locationId ?? ""} onChange={(event) => change(key, { locationId: event.target.value || null })}>
                        <option value="">Not set</option>
                        {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
                      </SelectField></div>
                    ) : null}
                    <Button variant="ghost" className="px-3" aria-label={`Remove ${name}, period ${index + 1}`} onClick={() => edit(rows.filter((item) => item.key !== key))}><Trash2 aria-hidden="true" /></Button>
                    {errors.get(key) ? <p role="alert" className="text-sm text-danger-text max-sm:order-2 max-sm:col-span-3 sm:w-full">{errors.get(key)}</p> : null}
                  </div>
                ))}
              </div>
              <Button variant="outline" className="self-start justify-self-start" aria-label={`Add hours on ${name}`} onClick={() => add(weekday)}><Plus aria-hidden="true" />Add hours</Button>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted">Leave a gap between two periods for a break. Existing appointments stay when hours change.</p>
      <Button disabled={isPending || hasErrors} onClick={() => run(() => saveDoctorHoursAction({ clinicId, doctorId, hours: rows.map(({ row }) => row) }), () => setIsSaved(true))}>{isPending ? "Saving…" : "Save working hours"}</Button>
    </div>
  );
}
