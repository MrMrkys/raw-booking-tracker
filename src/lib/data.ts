import type { SupabaseClient } from '@supabase/supabase-js'
import type { Leads } from './domain'
import type { Booking, StaffUser } from './types'

export const BOOKING_SELECT = '*, travellers(*), checklist_items(item,status,note,updated_at,updated_by), addons(*)'

/** PostgREST returns at most 1,000 rows per request, so page until the list is complete. */
/** With a destination, only that destination's bookings are read; without, every booking (CSV export). */
export async function fetchBookings(sb: SupabaseClient, destination?: string): Promise<Booking[]> {
  const out: Booking[] = []
  for (let from = 0; ; from += 1000) {
    let q = sb.from('bookings').select(BOOKING_SELECT)
    if (destination) q = q.eq('destination', destination)
    const { data, error } = await q.order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    out.push(...((data ?? []) as Booking[]))
    if (!data || data.length < 1000) break
  }
  for (const b of out) b.travellers.sort((a, z) => a.position - z.position)
  return out
}

export async function fetchRefs(sb: SupabaseClient) {
  const [routes, users] = await Promise.all([
    sb.from('routes').select('id,name,code_prefix,active,destination').order('name'),
    sb.from('app_users').select('id,email,display_name,initials,role,active,destinations').order('display_name'),
  ])
  return { routes: (routes.data ?? []) as { id: string; name: string; code_prefix: string | null; active: boolean; destination: string }[], users: (users.data ?? []) as StaffUser[] }
}

/** FR-024: admin overrides of the lead times. Items with no row use the defaults in code. */
export async function fetchLeads(sb: SupabaseClient): Promise<Leads> {
  const { data } = await sb.from('lead_times').select('item,days')
  return Object.fromEntries((data ?? []).map((r: { item: string; days: number }) => [r.item, r.days]))
}

export type AddonOption = { id: string; name: string; active: boolean }
export async function fetchAddonOptions(sb: SupabaseClient): Promise<AddonOption[]> {
  const { data } = await sb.from('addon_options').select('id,name,active').order('name')
  return (data ?? []) as AddonOption[]
}
