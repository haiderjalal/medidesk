export interface TimedItem {
  id: string;
  /** Minutes since midnight. */
  start: number;
  end: number;
}

export interface Placement {
  lane: number;
  lanes: number;
}

/** Puts items that overlap side by side. Items that only touch share a lane. */
export function layoutLanes(items: TimedItem[]): Map<string, Placement> {
  const placements = new Map<string, Placement>();
  let group: { item: TimedItem; lane: number }[] = [];
  let laneEnds: number[] = [];
  const closeGroup = () => {
    for (const { item, lane } of group) placements.set(item.id, { lane, lanes: laneEnds.length });
    group = [];
    laneEnds = [];
  };
  for (const item of [...items].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (laneEnds.length > 0 && item.start >= Math.max(...laneEnds)) closeGroup();
    const free = laneEnds.findIndex((end) => end <= item.start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = item.end;
    group.push({ item, lane });
  }
  closeGroup();
  return placements;
}
