'use client'
import { ArrowUpRight, Save, Star, Trash2 } from 'lucide-react'
import { useRef, useTransition } from 'react'
import { useAsk } from '@/components/AskDialog'
import { InsightlyBadge } from '@/components/BookingFields'
import { ROOM_LABEL } from '@/lib/domain'
import type { Traveller } from '@/lib/types'

/**
 * One traveller on the booking page. Labels are linked to their fields, Save and Delete are icon buttons that say whose
 * they are, and Delete asks in a pop-up first (spec 005 FR-003). Dietary and medical saves as soon as you leave it
 * (spec 004 FR-016). On the lead traveller, fields Insightly sent carry a badge and are read-only for non-admins.
 */
export function TravellerRow({ t, canWrite, canRemove, locked, save, makeLead, remove, crm }: {
  t: Traveller
  /** Insightly's address, for the link to this traveller's own opportunity. */
  crm?: string
  canWrite: boolean
  canRemove: boolean
  /** True for staff who are not admins: Insightly's fields cannot be changed here. */
  locked: boolean
  save: (fd: FormData) => void | Promise<void>
  makeLead: () => void | Promise<void>
  remove: () => void | Promise<void>
}) {
  const form = useRef<HTMLFormElement>(null)
  const [pending, start] = useTransition()
  const { ask, dialog } = useAsk()
  const name = `${t.first_name} ${t.surname}`.trim() || 'this traveller'
  // Fields Insightly sent for this traveller (their own opportunity's contact). "status" is bookkeeping, not a field.
  const owned = new Set(Object.keys(t.insightly_values ?? {}).filter((k) => k !== 'status'))
  const ro = (k: string) => !canWrite || (locked && owned.has(k))
  const id = (k: string) => `t-${t.id}-${k}`
  const L = ({ k, children }: { k: string; children: React.ReactNode }) => <label className="label" htmlFor={id(k)}>{children}{owned.has(k) && <InsightlyBadge />}</label>

  const del = async () => {
    const ok = await ask({ title: `Remove ${name}?`, confirm: 'Remove traveller', danger: true,
      body: <p>{name} will be taken off this booking. The change history keeps a record.{t.is_lead && ' The next traveller becomes the lead passenger.'}</p> })
    if (ok) start(() => remove())
  }

  return (
    <form ref={form} action={save} aria-label={name} className="grid gap-3 pt-4 first:pt-0 border-t border-line first:border-t-0" aria-busy={pending}>
      {dialog}
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{name}</span>
        {t.insightly_id && crm && (
          <a href={`${crm}/details/Opportunity/${t.insightly_id}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-xs font-medium text-accent underline underline-offset-2">
            Opportunity {t.insightly_id}<ArrowUpRight size={12} aria-hidden /><span className="sr-only"> (opens Insightly in a new tab)</span></a>
        )}
        {t.is_lead ? <span className="chip chip-ok">Lead passenger</span>
          : canWrite && <button type="button" onClick={() => start(() => makeLead())} className="btn !min-h-8 !px-3 text-sm"><Star size={14} aria-hidden />Make lead</button>}
        {canWrite && (
          <span className="ml-auto flex gap-1">
            <button aria-label={`Save ${name}`} data-tip="Save" className="icon-btn icon-btn-ok"><Save size={18} aria-hidden /></button>
            {canRemove && <button type="button" onClick={del} aria-label={`Remove ${name}`} data-tip="Remove" className="icon-btn icon-btn-bad"><Trash2 size={18} aria-hidden /></button>}
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-x-3 gap-y-2 items-start">
        <div><L k="first_name">First name</L><input id={id('first_name')} name="first_name" required defaultValue={t.first_name} className="input" readOnly={ro('first_name')} /></div>
        <div><L k="surname">Surname</L><input id={id('surname')} name="surname" required defaultValue={t.surname} className="input" readOnly={ro('surname')} /></div>
        <div><L k="room_type">Room</L>
          {ro('room_type') && <input type="hidden" name="room_type" value={t.room_type ?? ''} />}
          <select id={id('room_type')} name={ro('room_type') ? undefined : 'room_type'} defaultValue={t.room_type ?? ''} disabled={ro('room_type')} className="input">
            <option value="">Not set</option>{Object.entries(ROOM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select></div>
        <div className="col-span-2 md:col-span-1 md:order-last"><L k="bike_height">Bike height</L><input id={id('bike_height')} name="bike_height" defaultValue={t.bike_height ?? ''} className="input" readOnly={ro('bike_height')} /></div>
        <div className="col-span-2 md:col-span-1"><L k="dietary_medical">Dietary and medical</L>
          <textarea id={id('dietary_medical')} name="dietary_medical" rows={1} defaultValue={t.dietary_medical ?? ''} className="input field-sizing-content" readOnly={ro('dietary_medical')}
            aria-describedby={canWrite && !ro('dietary_medical') ? id('diet-help') : undefined}
            onBlur={(e) => { if (e.currentTarget.value !== (t.dietary_medical ?? '')) form.current?.requestSubmit() }} />
          {canWrite && !ro('dietary_medical') && <p id={id('diet-help')} className="text-xs text-muted mt-1">Saves when you click away.</p>}
        </div>
      </div>
    </form>
  )
}
