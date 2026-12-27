import { z } from "zod";

const time = z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "Please enter a time.");

export const hoursRowSchema = z
  .object({ weekday: z.int().min(0).max(6), start: time, end: time, locationId: z.uuid().nullable() })
  // Midnight as an end means the end of that day.
  .refine(({ start, end }) => end === "00:00" || end > start, { path: ["end"], message: "The end must be after the start. For hours past midnight, end at 12:00 AM and add the rest to the next day." });
export type HoursRow = z.output<typeof hoursRowSchema>;

export const doctorHoursSchema = z.object({ clinicId: z.uuid(), doctorId: z.uuid(), hours: z.array(hoursRowSchema).max(70) });
export type DoctorHoursInput = z.output<typeof doctorHoursSchema>;

export const exceptionSchema = z
  .object({
    clinicId: z.uuid(),
    doctorId: z.uuid(),
    kind: z.enum(["leave", "extra_hours", "holiday"]),
    firstDay: z.iso.date("Please choose a date."),
    lastDay: z.iso.date("Please choose a date."),
    allDay: z.boolean(),
    startTime: z.string(),
    endTime: z.string(),
    note: z.string().trim().max(200, "Use at most 200 characters."),
  })
  .refine(({ firstDay, lastDay }) => lastDay >= firstDay, { path: ["lastDay"], message: "The last day must not be before the first." })
  .refine(({ kind, allDay }) => kind !== "extra_hours" || !allDay, { path: ["startTime"], message: "Extra hours need a start and end time." })
  .refine(({ allDay, startTime, endTime }) => allDay || (time.safeParse(startTime).success && time.safeParse(endTime).success), { path: ["startTime"], message: "Please enter a start and end time." })
  .refine(({ allDay, firstDay, lastDay, startTime, endTime }) => allDay || lastDay > firstDay || endTime > startTime, { path: ["endTime"], message: "The end must be after the start." });
export type ExceptionInput = z.output<typeof exceptionSchema>;

export const removeExceptionSchema = z.object({ clinicId: z.uuid(), exceptionId: z.uuid() });
