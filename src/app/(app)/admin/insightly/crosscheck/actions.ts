'use server'
import { revalidatePath } from 'next/cache'
import { serviceClient } from '@/lib/supabase/service'
import { applyRow, checkRow, type CrossRow } from '@/lib/insightly-crosscheck'
import { requirePerm } from '@/lib/session'

/** Rows per click, so one call stays well inside the time limit. The page repeats the call until none are left. */
const BATCH = 16
const PARALLEL = 4
const COLS = 'traveller_id,booking_id,opportunity_id,booking_opp'
export type Progress = { done: number; left: number; failed: number; error?: string }

async function inParallel<T>(items: T[], fn: (t: T) => Promise<void>) {
  const queue = [...items]
  await Promise.all(Array.from({ length: PARALLEL }, async () => { for (let t = queue.shift(); t; t = queue.shift()) await fn(t) }))
}

/** Reads the next unchecked opportunities from Insightly and stores what would change. Changes no booking. */
export async function checkNext(): Promise<Progress> {
  await requirePerm('admin.settings')
  const sb = serviceClient()
  const [{ data: rows, error }, { data: routes }, { data: users }] = await Promise.all([
    sb.from('insightly_crosscheck').select(COLS).is('checked_at', null).is('applied_at', null).order('opportunity_id').limit(BATCH),
    sb.from('routes').select('id,name,code_prefix,active'),
    sb.from('app_users').select('id,email,role,active'),
  ])
  if (error) return { done: 0, left: 0, failed: 0, error: error.message }
  let failed = 0
  await inParallel((rows ?? []) as CrossRow[], async (row) => {
    try {
      const r = await checkRow(sb, row, routes ?? [], users ?? [])
      await sb.from('insightly_crosscheck').update({ checked_at: new Date().toISOString(), diffs: r.diffs, checks: r.checks, hold: r.hold, error: null }).eq('traveller_id', row.traveller_id)
    } catch (e) {
      failed++
      await sb.from('insightly_crosscheck').update({ checked_at: new Date().toISOString(), error: e instanceof Error ? e.message : 'Failed' }).eq('traveller_id', row.traveller_id)
    }
  })
  const { count } = await sb.from('insightly_crosscheck').select('traveller_id', { count: 'exact', head: true }).is('checked_at', null).is('applied_at', null)
  revalidatePath('/admin/insightly/crosscheck')
  return { done: rows?.length ?? 0, left: count ?? 0, failed }
}

/** Checks everything again from the start (e.g. after fixes in Insightly). Applied rows are kept. */
export async function recheckAll(): Promise<void> {
  await requirePerm('admin.settings')
  await serviceClient().from('insightly_crosscheck').update({ checked_at: null }).is('applied_at', null)
  revalidatePath('/admin/insightly/crosscheck')
}

async function applyRows(rows: CrossRow[], linkOnly: boolean) {
  const sb = serviceClient()
  let failed = 0
  // The lead's opportunity first, so the booking is linked before its other passengers.
  for (const row of [...rows].sort((a, b) => Number(b.booking_opp) - Number(a.booking_opp))) {
    try {
      const fields = await applyRow(sb, row, linkOnly)
      await sb.from('insightly_crosscheck').update({ applied_at: new Date().toISOString(), applied_fields: fields, error: null }).eq('traveller_id', row.traveller_id)
    } catch (e) {
      failed++
      await sb.from('insightly_crosscheck').update({ error: e instanceof Error ? e.message : 'Failed' }).eq('traveller_id', row.traveller_id)
    }
  }
  return failed
}

/** Applies the next checked bookings that have nothing held, whole bookings at a time. */
export async function applyReady(): Promise<Progress> {
  await requirePerm('admin.settings')
  const sb = serviceClient()
  const { data } = await sb.from('insightly_crosscheck').select(`${COLS},hold,error,checked_at`).is('applied_at', null)
  const all = (data ?? []) as (CrossRow & { hold: string | null; error: string | null; checked_at: string | null })[]
  const blocked = new Set(all.filter((r) => r.hold || r.error || !r.checked_at).map((r) => r.booking_id))
  const ready = all.filter((r) => !blocked.has(r.booking_id))
  const bookings = [...new Set(ready.map((r) => r.booking_id))].slice(0, 6)
  const failed = await applyRows(ready.filter((r) => bookings.includes(r.booking_id)), false)
  revalidatePath('/admin/insightly/crosscheck')
  const left = new Set(ready.map((r) => r.booking_id)).size - bookings.length
  return { done: bookings.length, left, failed }
}

/** One booking a person looked at: apply it anyway, or only link its travellers to Insightly. */
export async function applyBooking(fd: FormData) {
  await requirePerm('admin.settings')
  const booking = String(fd.get('booking') ?? '')
  const linkOnly = fd.get('mode') === 'link'
  const { data } = await serviceClient().from('insightly_crosscheck').select(COLS).eq('booking_id', booking).is('applied_at', null)
  await applyRows((data ?? []) as CrossRow[], linkOnly)
  revalidatePath('/admin/insightly/crosscheck')
}
