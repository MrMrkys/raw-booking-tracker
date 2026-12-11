'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { messageRows, parseItemKey, sheetKey, STATUS_LABEL, takenMessage, taskType, UUID, WORK_STATUS, type DailyStatus, type DueItem } from '@/lib/cs'
import { importSheet, type UploadResult } from '@/lib/cs-import'
import { fmtShortTime, plural } from '@/lib/format'
import { isoDate, str } from '@/lib/issues'
import { pageUrl } from '@/lib/return-to'
import { requirePerm } from '@/lib/session'

type Sb = Awaited<ReturnType<typeof requirePerm>>['sb']
const KINDS = ['welcome', 'thanks', 'recommendation', 'other']
const list = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean)

// Every action ends here, errors included: it clears the cached CS desk and booking pages, then goes back to the page.
const done = async (kind: 'error' | 'saved', msg: string, extra = ''): Promise<never> => {
  revalidatePath('/cs')
  revalidatePath('/bookings/[id]', 'page')
  return redirect(`${await pageUrl('/cs')}${extra}${kind}=${encodeURIComponent(msg)}`)
}

/** What is due now for this traveller (or booking), asked of the database so a form cannot invent one. */
async function dueItems(sb: Sb, kind: string, by: { traveller_id: string } | { booking_id: string }) {
  let q = sb.rpc('cs_due', { p_to: '9999-12-31' }).eq('kind', kind)
  for (const [k, v] of Object.entries(by)) q = q.eq(k, v)
  const { data, error } = await q
  return { items: (data ?? []) as DueItem[], error }
}

async function whoTook(sb: Sb, kind: string, traveller_id: string) {
  const { data: m } = await sb.from('cs_messages').select('state,done_by,done_at').eq('kind', kind).eq('traveller_id', traveller_id).maybeSingle()
  if (!m) return takenMessage(null)
  const { data: u } = await sb.from('app_users').select('display_name').eq('id', m.done_by).maybeSingle()
  return takenMessage({ state: m.state, by: u?.display_name ?? 'Someone', at: fmtShortTime(m.done_at) })
}

export async function markSent(fd: FormData) {
  const { sb, me } = await requirePerm('cs.desk')
  const sheet = sheetKey(str(fd, 'key'))
  if (sheet) {
    const { data: r, error } = await sb.from('cs_list').select('status,client,person').eq('id', sheet).maybeSingle()
    if (error) return done('error', error.message)
    if (!r) return done('error', 'This row is no longer here')
    if (!['todo', 'unrecorded'].includes(r.status)) return done('error', r.status === 'done' ? `Already done by ${r.person ?? 'someone'}` : `This is marked ${STATUS_LABEL[r.status as DailyStatus]}`)
    // The status is checked again as it is saved, so two people clicking at once record it once.
    const { data, error: e2 } = await sb.from('cs_list').update({ status: 'done', person: me.display_name }).eq('id', sheet).eq('status', r.status).select('id')
    if (e2) return done('error', e2.message)
    if (!data?.length) return done('error', 'Someone else just changed this')
    return done('saved', `Done for ${r.client}`, `undo=${encodeURIComponent(`list:${sheet}:${r.status}:${r.person ?? ''}`)}&`)
  }
  const k = parseItemKey(str(fd, 'key'))
  if (!k) return done('error', 'That message is not valid')
  const { items, error: e1 } = await dueItems(sb, k.kind, k)
  if (e1) return done('error', e1.message)
  if (!items.length) return done('error', await whoTook(sb, k.kind, k.traveller_id))
  const [row] = messageRows(items, 'sent', null)
  const { data, error } = await sb.from('cs_messages').insert(row).select('id').single()
  if (error?.code === '23505') return done('error', await whoTook(sb, k.kind, k.traveller_id))
  if (error) return done('error', error.message)
  return done('saved', `Done for ${row.client_name}`, `undo=${encodeURIComponent(`cs:${data.id}`)}&`)
}

export async function skipItem(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const k = parseItemKey(str(fd, 'key'))
  const reason = str(fd, 'reason')
  if (!k) return done('error', 'That message is not valid')
  if (!reason) return done('error', 'Give a reason')
  if (reason.length > 500) return done('error', 'The reason is too long (500 characters at most)')
  const one = await dueItems(sb, k.kind, k)
  if (one.error) return done('error', one.error.message)
  if (!one.items.length) return done('error', await whoTook(sb, k.kind, k.traveller_id))
  let items = one.items
  if (str(fd, 'whole') === '1') {
    const all = await dueItems(sb, k.kind, { booking_id: items[0].booking_id })
    if (all.error) return done('error', all.error.message)
    items = all.items
  }
  const { data, error } = await sb.from('cs_messages').upsert(messageRows(items, 'skipped', reason), { onConflict: 'traveller_id,kind', ignoreDuplicates: true }).select('client_name')
  if (error) return done('error', error.message)
  if (!data?.length) return done('error', await whoTook(sb, k.kind, k.traveller_id))
  return done('saved', data.length > 1 ? `Marked Do not send for ${data.length} travellers. To undo, put them back under All dates` : `Marked Do not send for ${data[0].client_name}`)
}

export async function putBack(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id')
  if (!UUID.test(id)) return done('error', 'That message is not valid')
  const { data, error } = await sb.from('cs_messages').delete().eq('id', id).select('id,kind')
  if (error) return done('error', error.message)
  if (!data?.length) return done('error', 'Could not remove this. It may already be gone, or you may not be allowed to')
  return done('saved', data[0].kind === 'other' ? 'Deleted' : 'Moved back to To do')
}

export async function saveTemplate(fd: FormData) {
  const { sb } = await requirePerm('cs.manage')
  const id = str(fd, 'id'), kind = str(fd, 'kind'), name = str(fd, 'name'), body = str(fd, 'body')
  if (id && !UUID.test(id)) return done('error', 'That template is not valid')
  if (!KINDS.includes(kind)) return done('error', 'Choose what kind of template it is')
  if (!name) return done('error', 'Name the template')
  if (!body) return done('error', 'Write the message')
  const row = { kind, name, body, codes: list(str(fd, 'codes')), words: list(str(fd, 'words')), route: str(fd, 'route') || null, town: str(fd, 'town') || null, subject: str(fd, 'subject') || null, active: ['on', '1', 'true'].includes(str(fd, 'active')) }
  if (!id) {
    const { error } = await sb.from('cs_templates').insert(row)
    if (error) return done('error', error.message)
    return done('saved', 'Template added')
  }
  const { data, error } = await sb.from('cs_templates').update(row).eq('id', id).select('id')
  if (error) return done('error', error.message)
  if (!data?.length) return done('error', 'The template was not saved. It may have been deleted, or you may not be allowed to edit it')
  return done('saved', 'Template saved')
}

export async function deleteTemplate(fd: FormData) {
  const { sb } = await requirePerm('cs.manage')
  const id = str(fd, 'id')
  if (!UUID.test(id)) return done('error', 'That template is not valid')
  const { data, error } = await sb.from('cs_templates').delete().eq('id', id).select('id')
  if (error) return done('error', error.message)
  if (!data?.length) return done('error', 'The template was not deleted. It may already be gone, or you may not be allowed to delete it')
  return done('saved', 'Template deleted')
}

export async function undoList(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const [, id, status, person] = /^list:([^:]+):(todo|unrecorded):(.{0,100})$/.exec(str(fd, 'token')) ?? []
  if (!id || !UUID.test(id)) return done('error', 'That row is not valid')
  const { data, error } = await sb.from('cs_list').update({ status, person: person || null }).eq('id', id).eq('status', 'done').select('id')
  if (error) return done('error', error.message)
  return data?.length ? done('saved', 'Moved back to To do') : done('error', 'This was already changed')
}

export async function saveListRow(fd: FormData) {
  const { sb, me } = await requirePerm('cs.desk')
  const id = str(fd, 'id'), status = str(fd, 'status')
  if (!UUID.test(id)) return done('error', 'That row is not valid')
  if (!Object.hasOwn(STATUS_LABEL, status)) return done('error', 'Choose a status')
  return finish(sb.from('cs_list').update({ status, reference: str(fd, 'reference') || null, person: str(fd, 'person') || (status === 'done' ? me.display_name : null), notes: str(fd, 'notes') || null }).eq('id', id).select('id'), 'Saved')
}

/** Saves one row, and says so when nothing was saved. */
async function finish(q: PromiseLike<{ data: unknown[] | null; error: { message: string; code?: string } | null }>, msg: string) {
  const { data, error } = await q
  if (error) return done('error', error.code === '23514' ? 'Something is missing or too long' : error.message)
  return data?.length ? done('saved', msg) : done('error', 'This was not saved. It may have been removed, or you may not be allowed to edit it')
}

export async function saveLog(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id'), sent_on = isoDate(str(fd, 'sent_on'))
  const refs = [...new Set(String(fd.get('reference') ?? '').split('\n').map((r) => r.trim()).filter(Boolean))]
  if (id && !UUID.test(id)) return done('error', 'That row is not valid')
  if (!sent_on) return done('error', 'Enter a date')
  if (!refs.length) return done('error', 'Enter a reference')
  if (refs.length > 200) return done('error', 'Add 200 references at most at a time')
  if (id && refs.length > 1) return done('error', 'Enter one reference')
  const row = { sent_on, type: str(fd, 'type') || null, route: str(fd, 'route') || null, person: str(fd, 'person') || null, response: str(fd, 'response') || null }
  return id ? finish(sb.from('cs_log').update({ ...row, reference: refs[0] }).eq('id', id).select('id'), 'Saved')
    : finish(sb.from('cs_log').insert(refs.map((reference) => ({ ...row, reference }))).select('id'), `Added ${plural(refs.length, 'notification')}`)
}

export async function saveTriage(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id'), raised_on = isoDate(str(fd, 'raised_on')), reference = str(fd, 'reference'), issue = str(fd, 'issue'), p = Number(str(fd, 'priority'))
  if (id && !UUID.test(id)) return done('error', 'That row is not valid')
  if (!raised_on) return done('error', 'Enter a date')
  if (!reference) return done('error', 'Enter a reference')
  if (!issue) return done('error', 'Describe the issue')
  const row = { raised_on, reference, issue, priority: [1, 2, 3, 4].includes(p) ? p : null, route: str(fd, 'route') || null, assigned_by: str(fd, 'assigned_by') || null, assigned_to: str(fd, 'assigned_to') || null, resolution: str(fd, 'resolution') || null }
  return finish(id ? sb.from('cs_triage').update(row).eq('id', id).select('id') : sb.from('cs_triage').insert(row).select('id'), id ? 'Saved' : 'Issue added')
}

export async function setTriageOpen(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id'), open = str(fd, 'open') === '1'
  if (!UUID.test(id)) return done('error', 'That row is not valid')
  return finish(sb.from('cs_triage').update({ open }).eq('id', id).eq('open', !open).select('id'), open ? 'Reopened' : 'Marked as resolved')
}

export async function saveWork(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id'), task = str(fd, 'task'), person = str(fd, 'person'), status = str(fd, 'status')
  if (id && !UUID.test(id)) return done('error', 'That row is not valid')
  if (!task) return done('error', 'Describe the task')
  if (!person) return done('error', 'Say who did it')
  if (!Object.hasOwn(WORK_STATUS, status)) return done('error', 'Choose a status')
  const row = { task, person, status, type: taskType(task), notes: str(fd, 'notes') || null }
  return finish(id ? sb.from('cs_work').update(row).eq('id', id).select('id') : sb.from('cs_work').insert(row).select('id'), id ? 'Saved' : 'Task added')
}

/** Reads an uploaded spreadsheet. The file itself is not kept. */
export async function uploadSheet(fd: FormData): Promise<UploadResult> {
  const { sb } = await requirePerm('cs.manage')
  const file = fd.get('file'), save = str(fd, 'save') === '1'
  if (!(file instanceof File) || !file.size) return { error: 'Choose the spreadsheet' }
  if (file.size > 4_000_000) return { error: 'That file is too big (4 MB at most)' }
  let given: Record<string, string>
  try { given = JSON.parse(str(fd, 'names') || '{}') } catch { return { error: 'The names could not be read. Reload the page and try again' } }
  const r = await importSheet(sb, Buffer.from(await file.arrayBuffer()), save, given)
  if (save) revalidatePath('/cs')
  return r
}
