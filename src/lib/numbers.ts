export type ParsedNumber = { value: number | null; text?: string }

const EMPTY = /^(|n\/?a|na|nil|none|-+|\?+)$/i

/** Price or discount in AUD from a cell: 8350, "$8,350", "na". Other text is returned in `text`, never dropped. */
export function parseMoney(v: unknown): ParsedNumber {
  if (v == null) return { value: null }
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? { value: v } : { value: null, text: String(v) }
  const s = String(v).trim()
  if (EMPTY.test(s)) return { value: null }
  const n = Number(s.replace(/aud|[$,\s]/gi, ''))
  return Number.isFinite(n) && n >= 0 ? { value: n } : { value: null, text: s }
}

/** Margin as a percentage 0..100. The sheets mix 0.45, 45, "45%" and text; values under 1 are fractions. */
export function parseMargin(v: unknown): ParsedNumber {
  if (v == null) return { value: null }
  const raw = typeof v === 'number' ? v : String(v).trim()
  if (typeof raw === 'string' && EMPTY.test(raw)) return { value: null }
  const n = typeof raw === 'number' ? raw : Number(raw.replace(/[%\s]/g, ''))
  if (!Number.isFinite(n)) return { value: null, text: String(v).trim() }
  const pct = Math.abs(n) < 1 ? n * 100 : n
  if (pct < -100 || pct > 100) return { value: null, text: String(v).trim() }
  return { value: Math.round(pct * 100) / 100 }
}
