import { z } from "zod";

/** Free text for medical records. PostgreSQL cannot store the null character, which some programs paste. */
export const clinicalText = (max: number) => z.string().max(max, `Use at most ${max} characters.`).transform((value) => value.replaceAll("\u0000", ""));
