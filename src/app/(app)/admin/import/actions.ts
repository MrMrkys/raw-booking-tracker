'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { fetchRefs } from '@/lib/data'
import { findHeaderRow, readFileSheets } from '@/lib/import/files'
import { parseImport, rowStatus, type ImportRow } from '@/lib/import/parse'
import { requirePerm } from '@/lib/session'

export type Preview = {
  error?: string
  fileName?: string
  routeId?: string
  salesAgentId?: string
  tabs?: { sheet: string; rows: number; skipped: number }[]
  rows?: (ImportRow & { status: 'valid' | 'warning' | 'error'; tab: string })[]
  mapping?: { header: string; target: string }[]
}

const MAX_BYTES = 8 * 1024 * 1024

/** Step 1: read the file and show what would happen. Nothing is saved. */
export async function previewImport(_prev: Preview, fd: FormData): Promise<Preview> {
  const { sb } = await requirePerm('admin.import')
  const file = fd.get('file')
  if (!(file instanceof File) || !file.size) return { error: 'Choose a .xlsx or .csv file' }
  if (file.size > MAX_BYTES) return { error: 'File is over 8 MB. Split it by tab and try again.' }
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { error: 'Only .xlsx and .csv files are accepted' }
  const routeId = String(fd.get('route_id') ?? '') || null
  const salesAgentId = String(fd.get('sales_agent_id') ?? '')
  if (!salesAgentId) return { error: 'Choose the sales agent these bookings belong to' }
  const year = Number(fd.get('default_year')) || null
  const { routes, users } = await fetchRefs(sb)
  let sheets
  try { sheets = await readFileSheets(file.name, Buffer.from(await file.arrayBuffer())) } catch { return { error: 'That file could not be read. Is it a valid .xlsx or .csv?' } }

  const rows: NonNullable<Preview['rows']> = []
  const tabs: NonNullable<Preview['tabs']> = []
  let mapping: Preview['mapping']
  for (const s of sheets) {
    const headerRow = findHeaderRow(s.data)
    if (headerRow < 0) continue // hotel lists, payment tabs and so on
    const r = parseImport(s.data, { routeId, routes, users, defaultYear: year, logYear: new Date().getFullYear(), headerRow })
    if (!r.rows.length) continue
    mapping ??= r.mapping
    tabs.push({ sheet: s.sheet, rows: r.rows.length, skipped: r.skipped.length })
    rows.push(...r.rows.map((x) => ({ ...x, status: rowStatus(x), tab: s.sheet })))
  }
  if (!rows.length) return { error: 'No booking tabs found. A booking tab needs a header row with VT REFERENCE or Client Surname near the top.' }

  // Duplicates: against the database and within the file (FR-014).
  const refs = rows.map((r) => String(r.booking.vt_ref ?? '').toLowerCase().trim()).filter(Boolean)
  const existing = new Set<string>()
  for (let i = 0; i < refs.length; i += 200) {
    const { data } = await sb.from('bookings').select('vt_ref').in('vt_ref', rows.map((r) => r.booking.vt_ref as string).filter(Boolean).slice(i, i + 200))
    data?.forEach((d: { vt_ref: string }) => existing.add(d.vt_ref.toLowerCase().trim()))
  }
  const seen = new Set<string>()
  for (const r of rows) {
    const k = String(r.booking.vt_ref ?? '').toLowerCase().trim()
    if (!k) continue
    if (existing.has(k) || seen.has(k)) r.duplicate = true
    seen.add(k)
  }
  return { fileName: file.name, routeId: routeId ?? undefined, salesAgentId, tabs, rows, mapping }
}

const chunk = <T,>(xs: T[], n: number) => Array.from({ length: Math.ceil(xs.length / n) }, (_, i) => xs.slice(i * n, i * n + n))
const fail = (m: string): never => redirect('/admin/import?error=' + encodeURIComponent(m))

/** Step 2: save. Errors are always skipped; warnings are saved; duplicates follow the chosen policy. */
export async function commitImport(fd: FormData) {
  const { sb, me } = await requirePerm('admin.import')
  let rows: NonNullable<Preview['rows']>
  try { rows = JSON.parse(String(fd.get('payload'))) } catch { return fail('Import data was damaged. Upload the file again.') }
  const fileName = String(fd.get('file_name') ?? 'import')
  const salesAgentId = String(fd.get('sales_agent_id'))
  const duplicates = fd.get('duplicates') === 'update' ? 'update' : 'skip'
  if (!Array.isArray(rows) || !salesAgentId) return fail('Import data was damaged. Upload the file again.')

  const { data: batch, error: be } = await sb.from('import_batches').insert({ file_name: fileName, sales_agent_id: salesAgentId, created_by: me.id }).select('id').single()
  if (be) return fail(be.message)

  const fresh = rows.filter((r) => !r.errors.length && !r.duplicate)
  const dupes = rows.filter((r) => !r.errors.length && r.duplicate)
  const failed: string[] = []
  let created = 0, updated = 0

  for (const part of chunk(fresh, 100)) {
    const payload = part.map((r) => ({ ...r.booking, sales_agent_id: (r.booking.sales_agent_id as string) ?? salesAgentId, import_batch_id: batch.id, created_by: me.id, updated_by: me.id }))
    const { data: ids, error } = await sb.from('bookings').insert(payload).select('id')
    if (error || !ids || ids.length !== part.length) { failed.push(`Rows ${part[0].rows[0]}-${part.at(-1)!.rows[0]}: ${error?.message ?? 'unexpected result'}`); continue }
    created += ids.length
    const withId = part.map((r, i) => ({ r, id: ids[i].id as string }))
    const ins = async (table: string, list: object[]) => { for (const c of chunk(list, 500)) if (c.length) { const { error: e } = await sb.from(table).insert(c); if (e) failed.push(`${table}: ${e.message}`) } }
    await ins('travellers', withId.flatMap(({ r, id }) => r.travellers.map((t) => ({ ...t, booking_id: id }))))
    await ins('notes', withId.flatMap(({ r, id }) => r.notes.map((n) => ({ ...n, booking_id: id, author_id: me.id }))))
    await ins('log_entries', withId.flatMap(({ r, id }) => r.logs.map((l) => ({ ...l, booking_id: id, author_id: me.id }))))
    await ins('addons', withId.flatMap(({ r, id }) => r.addons.map((a) => ({ ...a, booking_id: id, requested_by: me.id }))))
    const checks = withId.flatMap(({ r, id }) => r.checklist.map((c) => ({ ...c, booking_id: id, updated_by: me.id })))
    for (const c of chunk(checks, 500)) if (c.length) { const { error: e } = await sb.from('checklist_items').upsert(c); if (e) failed.push(`checklist: ${e.message}`) }
  }

  if (duplicates === 'update') {
    for (const r of dupes) {
      const { vt_ref, route_id, sales_agent_id, legacy, ...fields } = r.booking as Record<string, unknown>
      void route_id; void sales_agent_id; void legacy
      const { data, error } = await sb.from('bookings').update({ ...fields, updated_by: me.id }).ilike('vt_ref', String(vt_ref).replace(/[\\%_]/g, '\\$&')).select('id')
      if (error) failed.push(`${vt_ref}: ${error.message}`)
      else if (data?.length) updated += 1
    }
  }

  const counts = { created, updated, skipped_errors: rows.filter((r) => r.errors.length).length, skipped_duplicates: duplicates === 'skip' ? dupes.length : 0, failed }
  await sb.from('import_batches').update({ counts }).eq('id', batch.id)
  await sb.rpc('log_event', { p_type: 'import', p_detail: { file: fileName, ...counts } })
  revalidatePath('/bookings')
  redirect(`/admin/import?saved=${encodeURIComponent(`Created ${created}, updated ${updated}, skipped ${counts.skipped_errors} with errors and ${counts.skipped_duplicates} duplicates.` + (failed.length ? ` ${failed.length} problems: ${failed[0]}` : ''))}`)
}

/** Removes only what this import created. Bookings that were updated by it are not reverted. */
export async function undoImport(batchId: string) {
  const { sb } = await requirePerm('admin.import')
  const { count, error } = await sb.from('bookings').delete({ count: 'exact' }).eq('import_batch_id', batchId)
  if (error) return fail(error.message)
  await sb.from('import_batches').update({ status: 'undone' }).eq('id', batchId)
  await sb.rpc('log_event', { p_type: 'import_undone', p_detail: { batch: batchId, removed: count } })
  revalidatePath('/bookings')
  redirect(`/admin/import?saved=${encodeURIComponent(`Removed ${count ?? 0} bookings from this import.`)}`)
}
