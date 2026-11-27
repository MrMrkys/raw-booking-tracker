import { createHash, timingSafeEqual } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { runBackup } from '@/lib/backup-run'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

/** Called daily by Vercel Cron (vercel.json). Vercel sends "Authorization: Bearer $CRON_SECRET" when that variable is set. */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'Backups are not configured: set CRON_SECRET' }, { status: 503 })
  if (!same(req.headers.get('authorization') ?? '', `Bearer ${secret}`)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 })
  try {
    const r = await runBackup('schedule')
    return NextResponse.json({ ok: true, file: r.name, bytes: r.bytes })
  } catch (e) {
    console.error('[backup]', e)
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Backup failed' }, { status: 500 })
  }
}
