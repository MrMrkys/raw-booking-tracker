/** Overlap with the run just finished, so an edit saved while it ran is not missed. */
const OVERLAP_MS = 10 * 60_000

/** Insightly sends UTC, with or without the zone. One second early, so a change in the same second is read again. */
const before = (updated: string) => {
  const t = Date.parse(/(Z|[+-]\d\d:?\d\d)$/.test(updated) ? updated : `${updated.replace(' ', 'T')}Z`) - 1000
  return Number.isNaN(t) ? '' : new Date(t).toISOString()
}

/** Handles items (oldest change first) until done or out of time. `cursor` is where the next run starts, so a backlog
 *  shrinks every run; it is also saved every few items, so a killed run keeps its progress. `handle` returns false to stop. */
export async function workThrough<T extends { updated: string }>(items: T[], o: {
  since: string; startedAt: Date; every?: number
  outOfTime: () => boolean; handle: (item: T) => Promise<boolean>; save: (cursor: string) => Promise<unknown>
}): Promise<{ done: number; cursor: string }> {
  let done = 0
  let cursor = o.since
  for (const item of items) {
    if (o.outOfTime() || !(await o.handle(item))) return { done, cursor }
    done++
    const c = before(item.updated)
    if (c > cursor) cursor = c
    if (done % (o.every ?? 10) === 0) await o.save(cursor)
  }
  return { done, cursor: new Date(o.startedAt.getTime() - OVERLAP_MS).toISOString() }
}
