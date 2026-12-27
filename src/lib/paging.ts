import type { PostgrestError } from "@supabase/supabase-js";

import { fromDatabaseError } from "@/lib/errors";

export interface PageRequest {
  page: number;
  pageSize: number;
}

export interface PageOf<T> {
  items: T[];
  total: number;
}

interface PagedAnswer {
  data: unknown;
  error: PostgrestError | null;
  count: number | null;
}

export function toRange({ page, pageSize }: PageRequest): [from: number, to: number] {
  const from = (page - 1) * pageSize;
  return [from, from + pageSize - 1];
}

/** A page past the end is empty rather than an error: the last item on it may just have been removed. */
export function readPage<T>({ data, error, count }: PagedAnswer, parse: (rows: unknown) => T[]): PageOf<T> {
  if (error?.code === "PGRST103") return { items: [], total: count ?? 0 };
  if (error) throw fromDatabaseError(error);
  return { items: parse(data), total: count ?? 0 };
}
