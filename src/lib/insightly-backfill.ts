import { createGate, flattenOpportunity } from './insightly'

type Route = { id: string; name: string; code_prefix: string | null; active?: boolean; destination: string }

export const BACKFILL_PAGE = 500
/** Opportunities changed after this are read. The oldest eligible one for the new destinations was last changed 25 Jun 2026. */
export const BACKFILL_SINCE = '2026-06-01T00:00:00Z'

/** The routes added with the destination views (migration 0022). Camino routes are left out so old-sheet bookings
 *  that are not linked yet are never doubled; Madeira is the one new route filed under Camino. */
const inScope = (r: Route) => r.destination !== 'camino' || (r.code_prefix ?? '').toUpperCase() === 'POM'

/** One page of raw Insightly opportunities → those that would make a new booking on a backfilled route. */
export function backfillCandidates(page: Record<string, unknown>[], routes: Route[], linked: Set<number>): { id: number; destination: string }[] {
  const out: { id: number; destination: string }[] = []
  for (const raw of page) {
    const id = Number(raw.OPPORTUNITY_ID)
    if (!id || linked.has(id)) continue
    const g = createGate(flattenOpportunity(raw), routes)
    if ('skip' in g) continue
    const route = g.route as Route
    if (inScope(route)) out.push({ id, destination: route.destination })
  }
  return out
}
