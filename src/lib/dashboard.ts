export const SERIES: readonly string[] = [
  'var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)', 'var(--c8)',
]

// Largest first; the first 8 get a colour, the rest collapse into one "other" group.
export function assignSeries<T extends { key: string; n: number }>(
  items: T[],
): { shown: (T & { colour: string })[]; other: { n: number; count: number } | null } {
  const ranked = items.filter((i) => i.n > 0).sort((a, b) => b.n - a.n)
  const shown = ranked.slice(0, SERIES.length).map((item, i) => ({ ...item, colour: SERIES[i] }))
  const rest = ranked.slice(SERIES.length)
  const other = rest.length ? { n: rest.reduce((sum, i) => sum + i.n, 0), count: rest.length } : null
  return { shown, other }
}
