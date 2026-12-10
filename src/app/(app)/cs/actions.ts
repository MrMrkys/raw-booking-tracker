'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { messageRows, parseItemKey, takenMessage, UUID, type DueItem } from '@/lib/cs'
import { isDestination } from '@/lib/destination'
import { fmtShortTime } from '@/lib/format'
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
  const { sb } = await requirePerm('cs.desk')
  const k = parseItemKey(str(fd, 'key'))
  if (!k) return done('error', 'That message is not valid')
  const { items, error: e1 } = await dueItems(sb, k.kind, k)
  if (e1) return done('error', e1.message)
  if (!items.length) return done('error', await whoTook(sb, k.kind, k.traveller_id))
  const [row] = messageRows(items, 'sent', null)
  const { data, error } = await sb.from('cs_messages').insert(row).select('id').single()
  if (error?.code === '23505') return done('error', await whoTook(sb, k.kind, k.traveller_id))
  if (error) return done('error', error.message)
  return done('saved', `Sent to ${row.client_name}`, `undo=${encodeURIComponent(`cs:${data.id}`)}&`)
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
  return done('saved', data.length > 1 ? `Marked Do not send for ${data.length} travellers. To undo, put them back on the Sent tab` : `Marked Do not send for ${data[0].client_name}`)
}

export async function putBack(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id')
  if (!UUID.test(id)) return done('error', 'That message is not valid')
  const { data, error } = await sb.from('cs_messages').delete().eq('id', id).select('id,kind')
  if (error) return done('error', error.message)
  if (!data?.length) return done('error', 'Could not remove this. It may already be gone, or you may not be allowed to')
  return done('saved', data[0].kind === 'other' ? 'Deleted' : 'Put back')
}

export async function saveReply(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const id = str(fd, 'id'), reply = str(fd, 'reply')
  if (!UUID.test(id)) return done('error', 'That message is not valid')
  if (reply.length > 5000) return done('error', 'The reply is too long (5,000 characters at most)')
  const { data, error } = await sb.from('cs_messages').update({ reply: reply || null }).eq('id', id).select('id')
  if (error) return done('error', error.message)
  if (!data?.length) return done('error', 'The reply was not saved. The message may have been removed, or you may not be allowed to edit it')
  return done('saved', reply ? 'Reply saved' : 'Reply cleared')
}

export async function addMessage(fd: FormData) {
  const { sb } = await requirePerm('cs.desk')
  const type = str(fd, 'type'), name = str(fd, 'client_name'), dest = str(fd, 'destination'), date = isoDate(str(fd, 'message_date'))
  if (!type) return done('error', 'Name the message')
  if (type.length > 100) return done('error', 'The message name is too long (100 characters at most)')
  if (!name) return done('error', 'Name the client')
  if (dest && !isDestination(dest)) return done('error', 'Choose a destination')
  if (!date) return done('error', 'Enter a date')
  const { error } = await sb.from('cs_messages').insert({ kind: 'other', type, state: 'sent', client_name: name, destination: dest || null, message_date: date })
  if (error) return done('error', error.message)
  return done('saved', `Added ${type} for ${name}`)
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
