export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parsePage(value: string | string[] | undefined): number {
  const page = Number(firstValue(value));
  return Number.isSafeInteger(page) && page > 0 && page <= 100_000 ? page : 1;
}
