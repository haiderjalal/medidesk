/**
 * Marks work that starts before we know it is needed, so that it does not wait in line.
 * If it fails, only the code that awaits it finds out.
 */
export function startEarly<T>(work: Promise<T>): Promise<T> {
  work.catch(() => undefined);
  return work;
}
