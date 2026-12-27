const E164 = /^\+[1-9][0-9]{7,14}$/;

/** Accepts Pakistani local numbers and international ones. Returns null when it is not a phone number. */
export function normalizePhone(input: string): string | null {
  const text = input.trim();
  if (!/^\+?[0-9][0-9\s()-]*$/.test(text)) return null;
  const digits = text.replace(/\D/g, "");
  let result: string;
  if (text.startsWith("+")) result = `+${digits}`;
  else if (digits.startsWith("00")) result = `+${digits.slice(2)}`;
  else if (digits.startsWith("0")) result = `+92${digits.slice(1)}`;
  else if (digits.startsWith("92") && digits.length === 12) result = `+${digits}`;
  else if (digits.startsWith("3") && digits.length === 10) result = `+92${digits}`;
  else return null;
  // "+92 0300 1234567" is a common slip.
  result = result.replace(/^\+920/, "+92");
  if (result.startsWith("+92") && !/^\+92[1-9][0-9]{8,9}$/.test(result)) return null;
  return E164.test(result) ? result : null;
}

export function formatPhone(phone: string): string {
  const mobile = /^\+92(3[0-9]{2})([0-9]{7})$/.exec(phone);
  return mobile ? `+92 ${mobile[1]} ${mobile[2]}` : phone;
}
