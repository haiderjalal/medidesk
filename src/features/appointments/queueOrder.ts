import type { QueueStatus } from "@/features/appointments/status";

const ORDER = { in_progress: 0, called: 1, waiting: 2, completed: 3, left: 3 } as const satisfies Record<QueueStatus, number>;

interface QueuePlace {
  status: QueueStatus;
  isUrgent: boolean;
  token: number;
}

export const isStillHere = ({ status }: { status: QueueStatus }): boolean => ORDER[status] < 3;

/** With the doctor first, then called, then urgent, then by token. */
export function compareQueuePlaces(a: QueuePlace, b: QueuePlace): number {
  return ORDER[a.status] - ORDER[b.status] || Number(b.isUrgent) - Number(a.isUrgent) || a.token - b.token;
}
