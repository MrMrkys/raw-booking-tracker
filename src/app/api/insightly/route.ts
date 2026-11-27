import { createHash, timingSafeEqual } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { NextResponse, type NextRequest } from 'next/server'
import { fetchOpportunity, mapOpportunity } from '@/lib/insightly'

export const dynamic = 'force-dynamic'
export const maxDuration = 30

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest())

/** Insightly calls this when an Opportunity is created. The call carries only the record number; the details are read from the Insightly API. */
export async function POST(req: NextRequest) {
  const secret = process.env.INSIGHTLY_WEBHOOK_SECRET
  // APP_SERVICE_ROLE_KEY wins: the integration-managed SUPABASE_SERVICE_ROLE_KEY in Vercel points at an old project.
  const serviceKey = process.env.APP_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret || !serviceKey) return NextResponse.json({ error: 'Intake is not configured' }, { status: 503 })
  const given = req.headers.get('x-webhook-secret') ?? req.nextUrl.searchParams.get('key') ?? ''
  if (!given || !same(given, secret)) return NextResponse.json({ error: 'Not allowed' }, { status: 401 })

  let body: Record<string, unknown> = {}
  try {
    const raw = await req.text()
    if (raw.length < 100_000) body = raw.trim().startsWith('{') ? JSON.parse(raw) : Object.fromEntries(new URLSearchParams(raw))
  } catch { /* handled below: no id */ }
  const id = Number(body.id ?? body.OPPORTUNITY_ID ?? body.RECORD_ID ?? body.record_id ?? req.nextUrl.searchParams.get('id'))
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'Send the opportunity number as "id"' }, { status: 400 })
  const dry = req.nextUrl.searchParams.get('dry') === '1'

  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, { auth: { persistSession: false } })
  const audit = (result: string, extra: Record<string, unknown> = {}) =>
    sb.from('audit_events').insert({ event_type: 'insightly_intake', detail: { opportunity: id, result, dry, ...extra } })

  try {
    const { data: dupe } = await sb.from('bookings').select('id').eq('insightly_id', id).maybeSingle()
    if (dupe) { await audit('duplicate', { booking: dupe.id }); return NextResponse.json({ status: 'duplicate', booking: dupe.id }) }

    const [{ data: routes }, { data: users }, opp] = await Promise.all([
      sb.from('routes').select('id,name,code_prefix,active'),
      sb.from('app_users').select('id,email,role,active'),
      fetchOpportunity(id),
    ])
    const m = mapOpportunity(opp.flat, opp.contact, opp.ownerEmail, routes ?? [], users ?? [])
    if ('skip' in m) { await audit('skipped', { reason: m.skip }); return NextResponse.json({ status: 'skipped', reason: m.skip }) }
    if (dry) return NextResponse.json({ status: 'dry-run', booking: m.booking, traveller: m.traveller, note: m.note })

    const { data: row, error } = await sb.from('bookings').insert(m.booking).select('id').single()
    if (error) {
      if (error.code === '23505') { await audit('duplicate'); return NextResponse.json({ status: 'duplicate' }) }
      throw new Error(error.message)
    }
    await sb.from('travellers').insert({ ...m.traveller, booking_id: row.id })
    await sb.from('notes').insert({ booking_id: row.id, category: 'general', body: m.note })
    await audit('created', { booking: row.id })
    return NextResponse.json({ status: 'created', booking: row.id })
  } catch (e) {
    await audit('failed', { error: e instanceof Error ? e.message : 'unknown' })
    return NextResponse.json({ error: 'Could not create the booking' }, { status: 500 })
  }
}

/** Browser-friendly check: a GET works only as a dry run (nothing is created) and still needs the secret. */
export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('dry') !== '1') return new NextResponse(null, { status: 405 })
  return POST(req)
}
