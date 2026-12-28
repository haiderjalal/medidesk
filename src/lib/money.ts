const MINOR_PER_RUPEE = 100;

/** "1,500" or "1500.50" to paisa, without floating point. Null when it is not an amount. */
export function parseMoney(text: string): number | null {
  const match = /^([0-9]{1,9})(?:\.([0-9]{1,2}))?$/.exec(text.trim().replaceAll(",", ""));
  return match ? Number(match[1]) * MINOR_PER_RUPEE + Number((match[2] ?? "").padEnd(2, "0")) : null;
}

/** Paisa as plain text for an input, for example "1500" or "1500.50". */
export function toMoneyInput(minor: number): string {
  const paisa = minor % MINOR_PER_RUPEE;
  return `${(minor - paisa) / MINOR_PER_RUPEE}${paisa ? `.${String(paisa).padStart(2, "0")}` : ""}`;
}

export function formatMoney(minor: number): string {
  if (minor < 0) return `-${formatMoney(-minor)}`;
  const [rupees, paisa] = toMoneyInput(minor).split(".");
  return `Rs ${Number(rupees).toLocaleString("en-US")}${paisa ? `.${paisa}` : ""}`;
}
