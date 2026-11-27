import { gzipSync } from 'node:zlib'
import { createClient } from '@supabase/supabase-js'
import { BACKUP_ORDER, backupName, expiredBackups, takeBackup, type BackupTable } from './backup'

export const BACKUP_BUCKET = 'backups'

/** Service-key client: a backup must read every row whatever RLS says, and the bucket has no policies so only this key reaches it. */
export function serviceClient() {
  const key = process.env.APP_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) throw new Error('Backups are not configured: the service key is missing')
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false } })
}

/** Takes a backup, stores it gzipped in the private bucket as YYYY-MM-DD.json.gz, and removes files past the retention window. */
export async function runBackup(trigger: 'schedule' | 'admin', now = new Date()) {
  const sb = serviceClient()
  const backup = await takeBackup(async (t, from, to) => {
    let q = sb.from(t).select('*')
    for (const c of BACKUP_ORDER[t as BackupTable] ?? ['id']) q = q.order(c)
    const { data, error } = await q.range(from, to)
    if (error) throw new Error(`${t}: ${error.message}`)
    return data ?? []
  }, now)
  const { data: buckets } = await sb.storage.listBuckets()
  if (!buckets?.some((b) => b.id === BACKUP_BUCKET)) {
    const { error } = await sb.storage.createBucket(BACKUP_BUCKET, { public: false })
    if (error && !/exists/i.test(error.message)) throw new Error(`Could not create the backups bucket: ${error.message}`)
  }
  const name = backupName(now)
  const body = gzipSync(JSON.stringify(backup))
  const { error } = await sb.storage.from(BACKUP_BUCKET).upload(name, body, { contentType: 'application/gzip', upsert: true })
  if (error) throw new Error(`Could not store the backup: ${error.message}`)
  const { data: files } = await sb.storage.from(BACKUP_BUCKET).list('', { limit: 1000 })
  const old = expiredBackups((files ?? []).map((f) => f.name), now)
  if (old.length) await sb.storage.from(BACKUP_BUCKET).remove(old)
  const rows = Object.fromEntries(Object.entries(backup.tables).map(([t, r]) => [t, r.length]))
  await sb.from('audit_events').insert({ event_type: 'backup', detail: { file: name, bytes: body.length, trigger, bookings: rows.bookings, removed: old.length } })
  return { name, bytes: body.length, rows }
}

export async function listBackups() {
  const sb = serviceClient()
  const { data } = await sb.storage.from(BACKUP_BUCKET).list('', { limit: 100, sortBy: { column: 'name', order: 'desc' } })
  return (data ?? []).filter((f) => f.name.endsWith('.json.gz')).map((f) => ({ name: f.name, bytes: Number((f.metadata as { size?: number } | null)?.size ?? 0) }))
}

export async function backupDownloadUrl(name: string) {
  const { data, error } = await serviceClient().storage.from(BACKUP_BUCKET).createSignedUrl(name, 60, { download: true })
  if (error || !data) throw new Error(error?.message ?? 'No link')
  return data.signedUrl
}
