/** Trip-code prefix -> route. A route's prefix field may hold several prefixes, comma separated; the longest match wins. */
export function matchRoute<T extends { code_prefix: string | null }>(code: string | null | undefined, routes: T[]): T | undefined {
  const c = (code ?? '').trim().toLowerCase()
  if (!c) return undefined
  let best: T | undefined
  let len = 0
  for (const r of routes) {
    for (const p of (r.code_prefix ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)) {
      if (c.startsWith(p) && p.length > len) { best = r; len = p.length }
    }
  }
  return best
}
