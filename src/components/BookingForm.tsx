'use client'
import { ActionForm, type FormResult } from '@/components/ActionForm'
import { useAsk } from '@/components/AskDialog'
import { validateDates } from '@/lib/dates'

/**
 * The booking form (new booking, and the record on the booking page). Before sending it:
 * - asks to confirm a change of route or VT reference on an existing booking (FR-004);
 * - checks the date rules. An admin is asked for a reason in a pop-up; everyone else sees the problem (FR-008).
 */
export function BookingForm({ id, action, canOverride, initial, routes = [], bar, className, children }: {
  id?: string
  action: (fd: FormData) => Promise<FormResult>
  canOverride: boolean
  /** The saved route and VT reference, on an existing booking. */
  initial?: { route_id: string; vt_ref: string | null }
  routes?: { id: string; name: string }[]
  bar?: boolean
  className?: string
  children: React.ReactNode
}) {
  const { ask, dialog } = useAsk()
  const clean = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, x]) => [k, typeof x === 'string' && x.trim() ? x.trim() : null])) as Record<string, string | null>

  const guard = async (fd: FormData) => {
    const v = clean(fd)
    if (initial) {
      const changes: string[] = []
      const name = (rid: string | null) => routes.find((r) => r.id === rid)?.name ?? 'none'
      if (v.route_id && v.route_id !== initial.route_id) changes.push(`Route from ${name(initial.route_id)} to ${name(v.route_id)}`)
      if ((v.vt_ref ?? '').toLowerCase() !== (initial.vt_ref ?? '').toLowerCase()) changes.push(`VT reference from ${initial.vt_ref ?? 'blank'} to ${v.vt_ref ?? 'blank'}`)
      if (changes.length) {
        const ok = await ask({
          title: 'Change the route or VT reference?', confirm: 'Yes, change it',
          body: <><ul className="list-disc pl-5">{changes.map((c) => <li key={c}>{c}</li>)}</ul><p className="text-muted">These link the booking to Vuetrip and decide which checklist and lead times apply. Check before saving.</p></>,
        })
        if (!ok) return null
      }
    }
    const errors = validateDates(v)
    if (errors.length && canOverride) {
      const reason = await ask({
        title: 'Save dates that break the date rules?', confirm: 'Save with this reason', reason: 'Reason (kept as a note on the booking)',
        body: <><ul className="list-disc pl-5">{errors.map((e) => <li key={e}>{e}</li>)}</ul><p className="text-muted">As an admin you can save anyway. Say why.</p></>,
      })
      if (typeof reason !== 'string') return null
      fd.set('override_reason', reason)
    }
    return fd
  }

  const precheck = (fd: FormData): FormResult => {
    const errors = validateDates(clean(fd))
    if (!errors.length || (canOverride && String(fd.get('override_reason') ?? '').trim())) return
    return { error: errors.join('. ') + '.', tab: 'booking' }
  }

  return <>{dialog}<ActionForm id={id} action={action} guard={guard} precheck={precheck} bar={bar} className={className}>{children}</ActionForm></>
}
