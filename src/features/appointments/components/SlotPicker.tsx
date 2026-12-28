"use client";

import { useEffect, useId, useState, type ReactElement } from "react";

import { Notice } from "@/components/shared/Notice";
import { TextField } from "@/components/ui/field";
import { formatDay, formatTime, getLocalParts, isCalendarDay } from "@/lib/dates/calendar";
import { groupBy } from "@/lib/groupBy";
import type { ActionResult } from "@/types/action";

interface SlotPickerProps {
  /** Must keep its identity between renders, or the times load again each time. */
  loadSlots: (request: { doctorId: string; serviceId: string; from: string }) => Promise<ActionResult<string[]>>;
  doctorId: string;
  serviceId: string;
  timezone: string;
  today: string;
  initialDay?: string;
  /** Change this to load the times again, for example after one was taken. */
  version: number;
  value: string | null;
  onChange: (startsAt: string | null) => void;
  emptyText?: string;
}

const STAFF_EMPTY_TEXT = "No free times in these 7 days. Choose a later date, or check the doctor's working hours.";

export function SlotPicker({ loadSlots, doctorId, serviceId, timezone, today, initialDay, version, value, onChange, emptyText = STAFF_EMPTY_TEXT }: SlotPickerProps): ReactElement {
  const name = useId();
  const [from, setFrom] = useState(initialDay && initialDay >= today ? initialDay : today);
  const [answer, setAnswer] = useState<{ request: string; slots: string[]; error: string | null } | null>(null);
  const isValidDay = isCalendarDay(from);
  const request = [doctorId, serviceId, from, version].join("|");

  useEffect(() => {
    if (!isValidDay) return;
    let isCurrent = true;
    void loadSlots({ doctorId, serviceId, from })
      .catch(() => null)
      .then((result) => {
        if (!isCurrent) return;
        setAnswer(result?.success
          ? { request, slots: result.data, error: null }
          : { request, slots: [], error: result?.message ?? "Could not reach the server. Check your connection and try again." });
      });
    return () => { isCurrent = false; };
  }, [loadSlots, doctorId, serviceId, from, isValidDay, request]);

  const current = answer?.request === request ? answer : null;
  const days = groupBy(current?.slots ?? [], (slot) => getLocalParts(slot, timezone).day);
  return (
    <div className="space-y-4">
      <TextField label="Show times from" type="date" min={today} className="sm:max-w-56" value={from} onChange={(event) => { setFrom(event.target.value); onChange(null); }} />
      {current?.error ? <Notice tone="danger">{current.error}</Notice> : null}
      {!current && isValidDay ? <p role="status" className="text-muted">Loading free times…</p> : null}
      {current && !current.error && days.size === 0 ? <p className="rounded-xl bg-background px-4 py-6 text-center text-muted">{emptyText}</p> : null}
      {[...days].map(([day, slots]) => (
        <fieldset key={day}>
          <legend className="mb-2 font-semibold">{formatDay(day, { weekday: "long", day: "numeric", month: "long" })}</legend>
          <div className="flex flex-wrap gap-2">
            {slots.map((slot) => (
              <label key={slot} className="cursor-pointer">
                <input type="radio" name={name} className="peer sr-only" checked={value === slot} onChange={() => onChange(slot)} />
                <span className="inline-flex min-h-11 items-center rounded-xl border border-control/60 px-3.5 font-medium tabular-nums transition peer-checked:border-transparent peer-checked:bg-brand peer-checked:text-white peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-secondary hover:border-secondary">{formatTime(slot, timezone)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
