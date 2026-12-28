export const VITAL_TYPES = ["systolic", "diastolic", "pulse", "temperature", "respiratory_rate", "oxygen_saturation", "weight", "height", "blood_glucose"] as const;
export type VitalType = (typeof VITAL_TYPES)[number];

interface VitalDetails {
  label: string;
  unit: string;
  min: number;
  max: number;
}

/** Limits catch typing mistakes and wrong units. They say nothing about what is healthy. */
export const VITALS: Record<VitalType, VitalDetails> = {
  systolic: { label: "BP, upper", unit: "mmHg", min: 40, max: 300 },
  diastolic: { label: "BP, lower", unit: "mmHg", min: 20, max: 200 },
  pulse: { label: "Pulse", unit: "/min", min: 20, max: 300 },
  temperature: { label: "Temperature", unit: "°F", min: 80, max: 115 },
  respiratory_rate: { label: "Breathing rate", unit: "/min", min: 4, max: 120 },
  oxygen_saturation: { label: "Oxygen (SpO₂)", unit: "%", min: 40, max: 100 },
  weight: { label: "Weight", unit: "kg", min: 0.3, max: 400 },
  height: { label: "Height", unit: "cm", min: 20, max: 250 },
  blood_glucose: { label: "Blood glucose", unit: "mg/dL", min: 10, max: 1500 },
};

export type VitalValues = Partial<Record<VitalType, number>>;
export type VitalTexts = Partial<Record<VitalType, string>>;

export function describeVitalProblem(type: VitalType, value: number): string | null {
  const { min, max, unit } = VITALS[type];
  return value >= min && value <= max ? null : `Enter ${min} to ${max} ${unit}.`;
}

/** Splits what was typed into usable values and problems. A problem is never saved. */
export function readVitals(texts: VitalTexts): { values: VitalValues; problems: VitalTexts } {
  const values: VitalValues = {};
  const problems: VitalTexts = {};
  for (const type of VITAL_TYPES) {
    const text = texts[type]?.trim().replace(",", ".");
    if (!text) continue;
    const value = /^\d{1,4}(\.\d{1,2})?$/.test(text) ? Number(text) : NaN;
    const problem = Number.isNaN(value) ? "Enter a number." : describeVitalProblem(type, value);
    if (problem) problems[type] = problem;
    else values[type] = value;
  }
  if (values.systolic !== undefined && values.diastolic !== undefined && values.diastolic >= values.systolic) {
    problems.diastolic = "This must be below the upper number.";
    delete values.diastolic;
  }
  return { values, problems };
}

export function calculateBmi({ weight, height }: VitalValues): number | null {
  if (!weight || !height) return null;
  return Math.round((weight / (height / 100) ** 2) * 10) / 10;
}

/** For reading: blood pressure as one entry, then the rest in a fixed order. */
export function describeVitals(values: VitalValues): { label: string; text: string }[] {
  const { systolic, diastolic } = values;
  const rows: { label: string; text: string }[] = [];
  if (systolic !== undefined || diastolic !== undefined) rows.push({ label: "Blood pressure", text: `${systolic ?? "?"}/${diastolic ?? "?"} mmHg` });
  for (const type of VITAL_TYPES) {
    const value = values[type];
    if (value === undefined || type === "systolic" || type === "diastolic") continue;
    rows.push({ label: VITALS[type].label, text: `${value} ${VITALS[type].unit}` });
  }
  const bmi = calculateBmi(values);
  if (bmi !== null) rows.push({ label: "BMI", text: String(bmi) });
  return rows;
}
