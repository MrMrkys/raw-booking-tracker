import { gunzipSync } from 'node:zlib'
import { NextResponse, type NextRequest } from 'next/server'
import { restoreSql, type Backup } from '@/lib/backup'
import { BACKUP_BUCKET } from '@/lib/backup-run'
import { serviceClient } from '@/lib/supabase/service'
import { requirePerm } from '@/lib/session'

/** Admin download of one backup, either as the stored .json.gz or as the restore SQL to run in the Supabase SQL Editor. */
export async function GET(req: NextRequest) {
  const { sb } = await requirePerm('admin.export')
  const name = req.nextUrl.searchParams.get('name') ?? ''
  const as = req.nextUrl.searchParams.get('as') === 'sql' ? 'sql' : 'json'
  if (!/^\d{4}-\d{2}-\d{2}\.json\.gz$/.test(name)) return NextResponse.json({ error: 'Unknown backup' }, { status: 400 })
  const { data, error } = await serviceClient().storage.from(BACKUP_BUCKET).download(name)
  if (error || !data) return NextResponse.json({ error: 'Backup not found' }, { status: 404 })
  await sb.rpc('log_event', { p_type: 'backup_download', p_detail: { file: name, as } })
  const gz = Buffer.from(await data.arrayBuffer())
  if (as === 'json') {
    return new NextResponse(gz, { headers: { 'Content-Type': 'application/gzip', 'Content-Disposition': `attachment; filename="raw-bookings-${name}"`, 'Cache-Control': 'no-store' } })
  }
  const sql = restoreSql(JSON.parse(gunzipSync(gz).toString('utf8')) as Backup)
  return new NextResponse(sql, { headers: { 'Content-Type': 'application/sql; charset=utf-8', 'Content-Disposition': `attachment; filename="restore-${name.replace('.json.gz', '')}.sql"`, 'Cache-Control': 'no-store' } })
}
