const KEYS = new Set(['id', 'opportunityid', 'opportunity_id', 'recordid', 'record_id'])
const norm = (k: string) => k.toLowerCase().replace(/[\s-]/g, '')

/** Finds the opportunity number in whatever shape Insightly sends: flat, nested, or a list; any key case. Returns null when there is none. */
export function findOpportunityId(body: unknown, depth = 0): number | null {
  if (depth > 4 || body === null || typeof body !== 'object') return null
  if (Array.isArray(body)) {
    for (const item of body) { const f = findOpportunityId(item, depth + 1); if (f) return f }
    return null
  }
  const entries = Object.entries(body as Record<string, unknown>)
  for (const [k, v] of entries) {
    if (KEYS.has(norm(k)) && (typeof v === 'number' || typeof v === 'string')) {
      const n = Number(v)
      if (Number.isInteger(n) && n > 0) return n
    }
  }
  for (const [, v] of entries) { const f = findOpportunityId(v, depth + 1); if (f) return f }
  return null
}

/** Key names only (never values), so a failed call can be diagnosed without storing client data. */
export function shapeOf(body: unknown, depth = 0): unknown {
  if (depth > 3 || body === null || typeof body !== 'object') return typeof body
  if (Array.isArray(body)) return body.length ? [shapeOf(body[0], depth + 1)] : []
  return Object.fromEntries(Object.keys(body as object).slice(0, 40).map((k) => [k, shapeOf((body as Record<string, unknown>)[k], depth + 1)]))
}
