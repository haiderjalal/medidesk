type Level = "info" | "warn" | "error";
type Fields = Record<string, string | number | boolean | undefined>;

/** Structured logs. Pass IDs and codes only: never names, contact details or clinical text. */
function write(level: Level, event: string, fields: Fields = {}): void {
  console[level](JSON.stringify({ level, event, time: new Date().toISOString(), ...fields }));
}

export const logger = {
  info: (event: string, fields?: Fields): void => write("info", event, fields),
  warn: (event: string, fields?: Fields): void => write("warn", event, fields),
  error: (event: string, fields?: Fields): void => write("error", event, fields),
};
