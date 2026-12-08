import { NextResponse, type NextRequest } from 'next/server'
import { destinationLabel } from '@/lib/destination'
import { supabaseServer } from '@/lib/supabase/server'

/** Suggestions for the VT reference box. Signed-in staff only; row-level security still decides what they may see. */
export async function GET(req: NextRequest) {
  const sb = await supabaseServer()
  const { data: { user } } = await sb.auth.getUser()
  if (!user) return NextResponse.json({ error: 'sign in' }, { status: 401 })
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 40)
  if (q.length < 2) return NextResponse.json({ results: [] })
  const like = q.replace(/[\\%_,()]/g, '\\$&')
  const { data } = await sb.from('bookings').select('id,vt_ref,destination,trip_start_date,status,travellers(first_name,surname,is_lead)')
    .ilike('vt_ref', `%${like}%`).order('vt_ref').limit(8)
  const results = (data ?? []).map((b) => {
    const t = (b.travellers ?? []) as { first_name: string; surname: string; is_lead: boolean }[]
    const lead = t.find((x) => x.is_lead) ?? t[0]
    return { id: b.id, vt_ref: b.vt_ref, destination: destinationLabel(b.destination), trip_start_date: b.trip_start_date, status: b.status, lead: lead ? `${lead.first_name} ${lead.surname}` : '' }
  })
  return NextResponse.json({ results })
}
