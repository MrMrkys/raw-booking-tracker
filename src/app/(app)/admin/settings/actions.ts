'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { LEAD_ITEMS } from '@/lib/domain'
import { requirePerm } from '@/lib/session'

const done = (kind: 'error' | 'saved', msg: string): never => redirect(`/admin/settings?${kind}=${encodeURIComponent(msg)}`)

/** FR-024: one form saves every lead time. A value equal to the default removes the override. */
export async function saveLeadTimes(fd: FormData) {
  const { sb, me } = await requirePerm('admin.settings')
  const upserts: { item: string; days: number; updated_by: string; updated_at: string }[] = []
  const resets: string[] = []
  for (const it of LEAD_ITEMS) {
    const raw = String(fd.get(`lead_${it.key}`) ?? '').trim()
    if (raw === '') { resets.push(it.key); continue }
    const days = Number(raw)
    if (!Number.isInteger(days) || days < 0 || days > 365) return done('error', `${it.label}: enter whole days from 0 to 365`)
    if (days === it.lead) resets.push(it.key)
    else upserts.push({ item: it.key, days, updated_by: me.id, updated_at: new Date().toISOString() })
  }
  if (upserts.length) {
    const { error } = await sb.from('lead_times').upsert(upserts)
    if (error) return done('error', error.message)
  }
  if (resets.length) {
    const { error } = await sb.from('lead_times').delete().in('item', resets)
    if (error) return done('error', error.message)
  }
  revalidatePath('/', 'layout')
  return done('saved', 'Lead times saved')
}

export async function addAddonOption(fd: FormData) {
  const { sb } = await requirePerm('admin.settings')
  const name = String(fd.get('name') ?? '').trim()
  if (!name) return done('error', 'Name the add-on')
  const { error } = await sb.from('addon_options').insert({ name: name.slice(0, 200) })
  revalidatePath('/admin/settings')
  return error ? done('error', error.code === '23505' ? 'That add-on is already on the list' : error.message) : done('saved', 'Add-on added')
}

export async function saveAddonOption(id: string, fd: FormData) {
  const { sb } = await requirePerm('admin.settings')
  const name = String(fd.get('name') ?? '').trim()
  if (!name) return done('error', 'An add-on needs a name')
  const { error } = await sb.from('addon_options').update({ name: name.slice(0, 200), active: fd.get('active') === 'on' }).eq('id', id)
  revalidatePath('/admin/settings')
  return error ? done('error', error.code === '23505' ? 'That add-on is already on the list' : error.message) : done('saved', 'Saved')
}
