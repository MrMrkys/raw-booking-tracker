const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** 'yyyy-mm-dd' -> '5 May 2027' (no timezone maths: the value is a calendar date). */
export function fmtDate(d: string | null | undefined): string {
  if (!d) return ''
  const [y, m, day] = d.slice(0, 10).split('-').map(Number)
  return `${day} ${MONTHS[m - 1]} ${y}`
}
/** A moment in time, always labelled with its zone: the team works across Sydney and Manila, so a bare time is ambiguous. */
export const fmtDateTime = (iso: string, zone: 'sydney' | 'manila' = 'sydney') =>
  new Intl.DateTimeFormat('en-AU', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone === 'sydney' ? 'Australia/Sydney' : 'Asia/Manila' }).format(new Date(iso)) + (zone === 'sydney' ? ' Sydney' : ' Manila')
/** Short form for tight spots: "27 Nov, 11:03 pm Sydney". */
export const fmtShortTime = (iso: string) =>
  new Intl.DateTimeFormat('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Australia/Sydney' }).format(new Date(iso)) + ' Sydney'
/** Both zones, for a tooltip next to a Sydney time. */
export const fmtBothZones = (iso: string) => `${fmtDateTime(iso, 'sydney')} · ${fmtDateTime(iso, 'manila')}`
export const fmtMoney = (n: number | null | undefined) => (n == null ? '' : new Intl.NumberFormat('en-AU', { style: 'currency', currency: 'AUD' }).format(n))
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`
export const fmtPct = (n: number | null | undefined) => (n == null ? '' : `${Number(n)}%`)
/** Today in the business's timezone as yyyy-mm-dd. */
export const todayISO = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Sydney' }).format(new Date())
export const leadName = (b: { travellers: { is_lead: boolean; first_name: string; surname: string }[] }) => {
  const t = b.travellers.find((x) => x.is_lead) ?? b.travellers[0]
  return t ? `${t.first_name} ${t.surname}`.trim() : '(no traveller)'
}
