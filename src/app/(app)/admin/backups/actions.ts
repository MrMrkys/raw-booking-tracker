'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { runBackup } from '@/lib/backup-run'
import { requirePerm } from '@/lib/session'

export async function backupNow() {
  await requirePerm('admin.export')
  let msg: string
  try {
    const r = await runBackup('admin')
    msg = `saved=${encodeURIComponent(`Backup ${r.name} saved (${r.rows.bookings} bookings).`)}`
  } catch (e) {
    msg = `error=${encodeURIComponent(e instanceof Error ? e.message : 'Backup failed')}`
  }
  revalidatePath('/admin/backups')
  redirect(`/admin/backups?${msg}`)
}
