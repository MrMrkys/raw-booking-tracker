import { describe, expect, it } from 'vitest'
import { workThrough } from '@/lib/sweep'

const since = '2026-11-29T16:52:10.000Z'
const startedAt = new Date('2026-12-10T16:30:00Z')
const items = [1, 2, 3, 4, 5].map((n) => ({ n, updated: `2026-12-0${n} 08:00:00` }))
const run = (o: { time?: number; stopAt?: number; from?: typeof items } = {}) => {
  let left = o.time ?? 99
  const seen: number[] = []
  const saved: string[] = []
  return workThrough(o.from ?? items, {
    since, startedAt, every: 2,
    outOfTime: () => left-- <= 0,
    handle: async (i) => { if (i.n === o.stopAt) return false; seen.push(i.n); return true },
    save: async (c) => { saved.push(c) },
  }).then((r) => ({ ...r, seen, saved }))
}

describe('workThrough (Insightly sweep)', () => {
  it('finishes: the next run starts ten minutes before this one did', async () => {
    const r = await run()
    expect(r).toMatchObject({ seen: [1, 2, 3, 4, 5], done: 5, cursor: '2026-12-10T16:20:00.000Z' })
    // Saved along the way, so a killed run keeps its progress.
    expect(r.saved).toEqual(['2026-12-02T07:59:59.000Z', '2026-12-04T07:59:59.000Z'])
  })
  it('out of time: the next run starts at the last item done', async () => {
    expect(await run({ time: 3 })).toMatchObject({ seen: [1, 2, 3], done: 3, cursor: '2026-12-03T07:59:59.000Z' })
  })
  it('a stopped item is not counted and is read again next time', async () => {
    expect(await run({ stopAt: 4 })).toMatchObject({ done: 3, cursor: '2026-12-03T07:59:59.000Z' })
  })
  it('nothing done, or no change date: the cursor never moves back', async () => {
    expect((await run({ time: 0 })).cursor).toBe(since)
    expect((await run({ time: 1, from: [{ n: 1, updated: '' }, ...items] })).cursor).toBe(since)
  })
  it('a backlog clears over several runs', async () => {
    const r1 = await run({ time: 2 })
    const r2 = await run({ from: items.filter((i) => `${i.updated.replace(' ', 'T')}.000Z` > r1.cursor) })
    expect(new Set([...r1.seen, ...r2.seen])).toEqual(new Set([1, 2, 3, 4, 5]))
  })
})
