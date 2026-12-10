import { headers } from 'next/headers'

/** Params that open a pop-up or show a message; they are never carried back to the page. */
export const MODAL_PARAMS = ['edit', 'new', 'add', 'rename', 'editline', 'booking', 'delete', 'saved', 'error', 'msg']

/** The page the person was on (its filters, view and search kept), read from the Referer, with the pop-up and message params removed. */
export async function pageUrl(base: string): Promise<string> {
  try {
    const u = new URL((await headers()).get('referer') ?? '')
    if (u.pathname !== base) return base + '?'
    for (const k of MODAL_PARAMS) u.searchParams.delete(k)
    const qs = u.searchParams.toString()
    return `${base}?${qs ? qs + '&' : ''}`
  } catch { return base + '?' }
}
