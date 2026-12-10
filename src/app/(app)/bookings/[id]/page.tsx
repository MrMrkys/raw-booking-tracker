import { HelpLink } from '@/components/HelpLink'
import { AlertTriangle, ArrowUpRight, CalendarDays, Check, ChevronLeft, CircleCheck, PhoneOff, UsersRound } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ActionForm } from '@/components/ActionForm'
import { ChecklistRow, TabJump } from '@/components/BookingBits'
import { BookingSection, ContactField, InsightlyBadge, RequestsSection } from '@/components/BookingFields'
import { BookingForm } from '@/components/BookingForm'
import { HistoryList, NotesList, StatusBox, type HistItem } from '@/components/BookingLists'
import { TravellerRow } from '@/components/TravellerRow'
import { historyText, type HistRow } from '@/lib/history-text'
import { crmUrl } from '@/lib/insightly'
import { Modal, ModalCancel } from '@/components/Modal'
import { TabPanel, Tabs } from '@/components/Tabs'
import { StaffPicker } from '@/components/StaffPicker'
import { CHECKLIST, CONTACT_LABEL, defaultStatus, isOpenItem, statusesFor, CS_TYPE, MILESTONES, NOTE_CATEGORY, ROOM_LABEL, STATUS_LABEL, STATUS_NEEDS_REASON } from '@/lib/domain'
import { BOOKING_SELECT, fetchAddonOptions, fetchLeads, fetchRefs } from '@/lib/data'
import { destinationLabel } from '@/lib/destination'
import { fmtBothZones, fmtDate, fmtDateTime, fmtShortTime, leadName, todayISO } from '@/lib/format'
import { isUrgent, outstandingItems, paxWarning, tripCodeDateWarning } from '@/lib/outstanding'
import { messageName, type CS_LABEL } from '@/lib/cs'
import { CHANNEL_LABEL } from '@/lib/issues'
import { requireUser } from '@/lib/session'
import type { Booking } from '@/lib/types'
import * as A from '../actions'

type Note = { id: string; category: keyof typeof NOTE_CATEGORY; body: string; author_id: string | null; created_at: string }
type Log = { id: string; kind: 'ops' | 'cs'; entry_date: string; type: keyof typeof CS_TYPE | null; body: string; author_id: string | null; created_at: string }
const RECORD = 'booking-record'

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; tab?: string; ret?: string; delete?: string }> }) {
  const { id } = await params
  const { error, saved, tab, ret, delete: askDelete } = await searchParams
  const backHref = ret && /^\/bookings(\?[^\s#]*)?$/.test(ret) ? ret : '/bookings'
  const { sb, me, perms } = await requireUser()
  const [{ data }, { routes, users }, notes, logs, hist, issues, csMsgs, leads, addonOptions] = await Promise.all([
    sb.from('bookings').select(BOOKING_SELECT).eq('id', id).maybeSingle<Booking>(),
    fetchRefs(sb),
    sb.from('notes').select('*').eq('booking_id', id).order('created_at', { ascending: false }),
    sb.from('log_entries').select('*').eq('booking_id', id).order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('change_history').select('*').eq('booking_id', id).order('changed_at', { ascending: false }).limit(100),
    sb.from('complaints').select('id,client_name,contact_date,channel,summary,resolved_date,handled_by').eq('booking_id', id).order('contact_date', { ascending: false }),
    sb.from('cs_messages').select('id,kind,type,state,reason,client_name,reply,done_by,done_at').eq('booking_id', id).order('done_at', { ascending: false }),
    fetchLeads(sb),
    fetchAddonOptions(sb),
  ])
  if (!data) notFound()
  const b = { ...data, travellers: [...data.travellers].sort((a, z) => a.position - z.position) }
  const today = todayISO()
  const who = (uid: string | null) => users.find((u) => u.id === uid)?.display_name ?? 'Unknown'
  const open = outstandingItems(b, today, leads)
  const next = open.find((o) => o.due) ?? open[0]
  const warnings = [paxWarning(b), tripCodeDateWarning(b)].filter((w): w is string => !!w)
  const addonChoices = addonOptions.filter((o) => o.active)
  const canWrite = perms.has('bookings.write')
  const route = routes.find((r) => r.id === b.route_id)?.name
  const noteRows = (notes.data ?? []) as Note[]
  const logRows = (logs.data ?? []) as Log[]
  const opsLog = logRows.filter((l) => l.kind === 'ops')
  const csLog = logRows.filter((l) => l.kind === 'cs')
  const checklistOpen = CHECKLIST.filter((c) => isOpenItem(c.kind, b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind))).length
  const issueRows = (issues.data ?? []) as { id: string; client_name: string; contact_date: string; channel: keyof typeof CHANNEL_LABEL; summary: string; resolved_date: string | null; handled_by: string | null }[]
  const csRows = (csMsgs.data ?? []) as { id: string; kind: keyof typeof CS_LABEL; type: string | null; state: 'sent' | 'skipped'; reason: string | null; client_name: string; reply: string | null; done_by: string; done_at: string }[]
  const names = (uid: string) => users.find((u) => u.id === uid)?.display_name ?? routes.find((r) => r.id === uid)?.name
  const histItems: HistItem[] = ((hist.data ?? []) as HistRow[]).filter((h) => h.field !== 'updated_at' && h.field !== 'updated_by').map((h) => ({
    id: h.id, when: fmtDateTime(h.changed_at), source: h.source === 'insightly' ? 'insightly' : 'app',
    who: h.source === 'insightly' ? 'Insightly' : h.changed_by ? who(h.changed_by) : 'System', text: historyText(h, names),
  }))
  // FR-009: what Insightly sent is marked, and read-only for staff who are not admins.
  const ownedKeys = new Set(Object.keys(b.insightly_values ?? {}))
  const locked = me.role !== 'admin'
  const crm = crmUrl()
  const owned = { keys: ownedKeys, locked }
  const staff = users.filter((u) => u.active && u.role)
  const team = staff.filter((u) => u.destinations.includes(b.destination))
  const itemOpen = (c: (typeof CHECKLIST)[number]) => isOpenItem(c.kind, b.checklist_items.find((i) => i.item === c.key)?.status ?? defaultStatus(c.kind))
  const checklistSorted = [...CHECKLIST].sort((x, y) => Number(itemOpen(y)) - Number(itemOpen(x)))
  const lastChecklist = b.checklist_items.map((i) => i.updated_at).filter((v): v is string => !!v).sort().at(-1)
  const tabs = [
    { id: 'travellers', label: 'Travellers', badge: b.travellers.length },
    { id: 'booking', label: 'Booking details' },
    { id: 'requests', label: 'Special requests' },
    { id: 'checklist', label: 'Checklist', badge: checklistOpen },
    { id: 'logs', label: 'Ops and CS' },
    { id: 'notes', label: 'Notes', badge: noteRows.length },
    { id: 'issues', label: 'Client issues', badge: issueRows.filter((i) => !i.resolved_date).length },
    { id: 'messages', label: 'Messages', badge: csRows.filter((m) => m.state === 'sent').length },
    { id: 'history', label: 'History and status' },
  ]

  return (
    <div className="grid gap-4 w-full pb-24">
      {askDelete && perms.has('admin.delete') && (
        <Modal title="Delete this booking permanently?" closeHref={`/bookings/${id}`}>
          <form action={A.deleteBooking.bind(null, id)} className="modal-form">
            <div className="full grid gap-3 text-sm">
              <p><strong>{leadName(b)}</strong> · <span className="font-mono">{b.vt_ref ?? 'no VT reference'}</span> · {route} · {fmtDate(b.trip_start_date)}</p>
              <p className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">This cannot be undone. It removes the booking with its {b.travellers.length} traveller{b.travellers.length === 1 ? '' : 's'}, checklist, notes, Ops and CS entries, change history and {issueRows.length === 0 ? 'any' : `its ${issueRows.length}`} linked client issue{issueRows.length === 1 ? '' : 's'}. CS messages sent for it stay on the CS desk as records, without the link to this booking.</p>
              <p className="text-muted">If the trip is off, use <strong>Cancel booking</strong> instead. It keeps the record and the history.</p>
            </div>
            <div className="full"><label className="label" htmlFor="confirm_text">Type <span className="font-mono font-semibold">DELETE</span> to confirm</label><input id="confirm_text" name="confirm_text" autoComplete="off" required pattern="DELETE" title="Type DELETE in capital letters" className="input" /></div>
            <div className="modal-actions"><ModalCancel /><button className="btn btn-danger">Delete booking</button></div>
          </form>
        </Modal>
      )}
      <div><Link href={backHref} className="btn !min-h-9 inline-flex items-center gap-1"><ChevronLeft size={16} aria-hidden />Back to opportunities</Link></div>

      {/* Bento summary: who and what (Identity), when (Departure), what to be careful about (Alerts),
          what to do next (Outstanding), who owns it (People), how far along it is (Trail). Same facts as before, grouped. */}
      <header className="bento">
        <section className="tile lg:col-span-8 grid content-start gap-4" aria-label="Booking">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
            <h1 className="page-title">{leadName(b)}{b.travellers.length > 1 && <span className="text-muted font-semibold"> and {b.travellers.length - 1} more</span>} <HelpLink topic="booking" label="A booking" /></h1>
            <div className="flex flex-wrap items-center gap-2 md:ml-auto">
              <span className={`chip ${b.status === 'won' ? 'chip-ok' : ''}`}>{STATUS_LABEL[b.status]}</span>
              {b.trip_start_date < today && <span className="chip">Departed</span>}
              {canWrite && <TabJump tab="history" className="btn !min-h-8 !px-3 text-sm">Change status</TabJump>}
            </div>
          </div>
          <dl className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className="tile-inset col-span-2 md:col-span-1"><dt className="tile-label">VT reference</dt>
              <dd className="font-mono text-sm mt-0.5 break-words">{b.vt_ref ?? <span className="font-sans text-muted">Awaiting VT reference</span>}{b.extra_vt_refs.length > 0 && <span className="text-muted"> + {b.extra_vt_refs.join(', ')}</span>}</dd></div>
            <div className="tile-inset"><dt className="tile-label">Trip code</dt>
              <dd className="mt-0.5">{b.trip_code ? (b.insightly_url
                ? <a href={b.insightly_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent underline underline-offset-2" title="Open this booking in Insightly">{b.trip_code}<ArrowUpRight size={14} aria-hidden /><span className="sr-only"> (opens Insightly)</span></a>
                : <span className="font-medium">{b.trip_code}</span>) : <span className="text-muted">None</span>}</dd></div>
            <div className="tile-inset"><dt className="tile-label">Travellers</dt><dd className="mt-0.5 font-medium tabular-nums">{b.travellers.length}</dd></div>
          </dl>
        </section>

        <section className="tile lg:col-span-4 grid content-between gap-3" aria-label="Departure">
          <p className="tile-title"><CalendarDays size={16} aria-hidden className="text-accent" />Trip start</p>
          <p className="text-3xl font-bold tabular-nums leading-none tracking-tight">{fmtDate(b.trip_start_date)}</p>
          <p className="text-muted">{route}</p>
        </section>

        {(warnings.length > 0 || b.needs_review || b.may_contact === 'no') && (
          <section className="tile lg:col-span-12 grid gap-3 !bg-warn-soft !border-transparent" aria-label="Check before acting">
            {b.may_contact === 'no' && <p className="flex items-center gap-2 font-semibold text-bad"><PhoneOff size={16} aria-hidden />Do not contact this client</p>}
            {warnings.map((w) => <p key={w} className="flex items-start gap-2 text-warn font-medium"><AlertTriangle size={16} aria-hidden className="mt-0.5 shrink-0" />{w}</p>)}
            {b.needs_review && (
              <form action={A.markReviewed.bind(null, id)} className="flex flex-wrap items-center gap-3">
                <span className="chip chip-warn">From Insightly: check</span>
                <span className="text-sm">Created automatically. Check the details, add the other travellers, then mark it reviewed.</span>
                {canWrite && <button className="btn">Mark reviewed</button>}
              </form>
            )}
          </section>
        )}

        <section className="tile lg:col-span-7 grid content-start gap-3" aria-label="Outstanding">
          {next ? (
            <div>
              <p className="tile-label">Next step</p>
              <p className="mt-0.5 text-lg font-semibold">{next.label}{next.due && <span className={`chip ml-2 align-middle ${isUrgent(b.trip_start_date, today) ? 'chip-warn' : ''}`}>Due</span>}</p>
            </div>
          ) : <p className="flex items-center gap-2 font-medium text-ok"><CircleCheck size={18} aria-hidden />Nothing outstanding</p>}
          {[{ t: 'Due now', items: open.filter((o) => o !== next && o.due) }, { t: 'Coming up', items: open.filter((o) => o !== next && !o.due) }].filter((g) => g.items.length).map((g) => (
            <div key={g.t}>
              <p className="tile-label">{g.t} <span className="tabular-nums">({g.items.length})</span></p>
              <ul className="mt-1.5 flex flex-wrap gap-1.5">
                {g.items.map((o) => <li key={o.key} className={`chip ${o.due ? (isUrgent(b.trip_start_date, today) ? 'chip-warn' : 'text-ink !border-line-input') : ''}`}>{o.label}</li>)}
              </ul>
            </div>
          ))}
        </section>

        <section className="tile lg:col-span-5 grid content-start gap-3" aria-label="People">
          <p className="tile-title"><UsersRound size={16} aria-hidden className="text-accent" />People</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            <div><dt className="tile-label">Sales</dt><dd className={b.sales_agent_id ? 'font-medium' : 'text-muted'}>{b.sales_agent_id ? who(b.sales_agent_id) : 'Not assigned'}</dd></div>
            <div><dt className="tile-label">Ops</dt><dd className={b.ops_owner_id ? 'font-medium' : 'text-muted'}>{b.ops_owner_id ? who(b.ops_owner_id) : 'Not assigned'}</dd></div>
            <div><dt className="tile-label">Client contact</dt><dd className={b.may_contact === 'no' ? 'font-medium text-bad' : ''}>{CONTACT_LABEL[b.may_contact]}</dd></div>
            {b.cs_followup && <div><dt className="tile-label">CS follow-up</dt><dd className="break-words">{b.cs_followup}</dd></div>}
          </dl>
        </section>

        <section className="tile lg:col-span-12" aria-label="Trail">
          <ol className="grid md:grid-cols-6 gap-x-2 gap-y-3">
            {MILESTONES.map((m) => {
              const v = b[m.key as keyof Booking] as string | null
              return (
                <li key={m.key} className="group flex md:grid gap-3 md:gap-2 items-center md:items-start">
                  <span aria-hidden className="flex items-center gap-2 md:w-full">
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full border ${v ? 'bg-ok border-transparent text-surface' : 'border-line-input bg-tile'}`}>{v && <Check size={14} strokeWidth={3} />}</span>
                    <span className={`hidden md:block group-last:md:hidden h-0.5 grow rounded-full ${v ? 'bg-ok' : 'bg-line-strong'}`} />
                  </span>
                  <span><span className="block text-xs text-muted">{m.label}</span><span className={v ? 'font-medium' : 'text-muted'}>{v ? fmtDate(v) : 'Not yet'}</span></span>
                </li>
              )
            })}
          </ol>
        </section>
      </header>

      <Tabs tabs={tabs} initial={tab}>
        <TabPanel id="travellers">
          {b.travellers.filter((t) => t.insightly_id).length > 1 && (
            <p className="mb-4 text-sm flex flex-wrap items-center gap-x-2 gap-y-1"><InsightlyBadge />Each of these travellers booked through their own Insightly opportunity. Check that the right one is the lead passenger.</p>
          )}
          {canWrite && <p className="mb-4 text-sm text-muted">Changes to a traveller save as soon as you leave the field.</p>}
          <div className="grid gap-4">
            {b.travellers.map((t) => (
              <TravellerRow key={t.id} t={t} crm={crm} canWrite={canWrite} canRemove={b.travellers.length > 1} locked={locked}
                save={A.updateTraveller.bind(null, id, t.id)} makeLead={A.setLead.bind(null, id, t.id)} remove={A.removeTraveller.bind(null, id, t.id)} />
            ))}
          </div>
          {canWrite && (
            <details className="mt-4">
              <summary className="btn inline-flex">+ Add traveller</summary>
              <form action={A.addTraveller.bind(null, id)} className="mt-3 rounded-[var(--radius-md)] bg-[var(--hover)] p-3 grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                <div><label className="label" htmlFor="new-first">First name</label><input id="new-first" name="first_name" required className="input" /></div>
                <div><label className="label" htmlFor="new-surname">Surname</label><input id="new-surname" name="surname" required className="input" /></div>
                <div><label className="label" htmlFor="new-room">Room</label><select id="new-room" name="room_type" className="input"><option value="">Not set</option>{Object.entries(ROOM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div><label className="label" htmlFor="new-diet">Dietary and medical</label><input id="new-diet" name="dietary_medical" className="input" /></div>
                <div><label className="label" htmlFor="new-bike">Bike height</label><input id="new-bike" name="bike_height" className="input" /></div>
                <div><button className="btn btn-primary">Add traveller</button></div>
              </form>
            </details>
          )}
        </TabPanel>

        <BookingForm id={RECORD} action={A.updateBooking.bind(null, id)} canOverride={perms.has('admin.override_dates')} initial={{ route_id: b.route_id, vt_ref: b.vt_ref }} routes={routes} bar={canWrite}>
          <input type="hidden" name="expected" value={b.updated_at} />
          <fieldset disabled={!canWrite} className="contents">
            <TabPanel id="booking">
              {ownedKeys.size > 0 && (
                <p className="mb-4 text-sm flex flex-wrap items-center gap-x-2 gap-y-1"><InsightlyBadge />
                  <span>{locked ? 'These fields come from Insightly. Change them in Insightly and the booking follows.' : 'These fields come from Insightly. As an admin you can change them here, but Insightly is not updated, so change it there too.'}</span>
                  {b.insightly_url && <a href={b.insightly_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 font-medium text-accent underline underline-offset-2">Edit in Insightly<ArrowUpRight size={14} aria-hidden /><span className="sr-only"> (opens a new tab)</span></a>}
                </p>
              )}
              <BookingSection b={b} routes={routes.filter((r) => r.destination === b.destination || r.id === b.route_id)} users={users} meId={me.id} owned={owned} withOps={false} />
            </TabPanel>
            <TabPanel id="requests"><RequestsSection b={b} owned={owned} withCs={false} /></TabPanel>
          </fieldset>
        </BookingForm>

        <TabPanel id="checklist">
          {canWrite && <p role="status" className="text-sm text-muted mb-3 flex items-center gap-1.5"><Check size={16} aria-hidden className="text-ok" />All changes saved{lastChecklist && <span title={fmtBothZones(lastChecklist)}> · last change {fmtShortTime(lastChecklist)}</span>}. Pick a status, or type a note and click away.</p>}
          <div className="grid gap-3">
            {checklistSorted.map((c) => {
              const row = b.checklist_items.find((i) => i.item === c.key)
              const late = open.some((o) => o.key === c.key && o.due)
              return <ChecklistRow key={c.key} action={A.setChecklist.bind(null, id, c.key)} saved={row?.updated_at ? { text: fmtShortTime(row.updated_at), title: fmtBothZones(row.updated_at) } : undefined} label={c.label} status={row?.status ?? defaultStatus(c.kind)} note={row?.note ?? ''}
                options={Object.entries(statusesFor(c.kind))} disabled={!canWrite} due={late ? (isUrgent(b.trip_start_date, today) ? 'urgent' : 'due') : undefined} />
            })}
          </div>
        </TabPanel>

        <TabPanel id="logs">
          {b.may_contact === 'no' && <p className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm mb-4 flex items-center gap-2"><PhoneOff size={16} aria-hidden />Do not contact this client</p>}
          <div className="grid lg:grid-cols-2 gap-[var(--gap-bento)]">
            <section aria-labelledby="ops-h" className="tile-inset grid content-start gap-4">
              <h2 id="ops-h" className="tile-title">Ops</h2>
              <div className="max-w-xs"><label className="label" htmlFor="ops_owner_id">Ops owner</label>
                <select id="ops_owner_id" name="ops_owner_id" form={RECORD} defaultValue={b.ops_owner_id ?? ''} disabled={!canWrite} className="input">
                  <option value="">Not assigned</option>
                  {staff.map((u) => <option key={u.id} value={u.id}>{u.display_name}</option>)}
                </select></div>
              <div>
                <h3 className="font-medium">Ops log</h3>
                {canWrite && (
                  <form action={A.addLog.bind(null, id, 'ops')} className="mt-2 grid sm:grid-cols-[9.5rem_1fr_auto] gap-2 items-end">
                    <div><label className="label" htmlFor="ops-date">Date</label><input id="ops-date" type="date" name="entry_date" defaultValue={today} className="input" /></div>
                    <div><label className="label" htmlFor="ops-body">What happened</label><input id="ops-body" name="body" required maxLength={2000} className="input" /></div>
                    <button className="btn">Add entry</button>
                  </form>
                )}
                <LogList rows={opsLog} who={who} />
              </div>
            </section>

            <section aria-labelledby="cs-h" className="tile-inset grid content-start gap-4">
              <h2 id="cs-h" className="tile-title">Customer service</h2>
              <fieldset disabled={!canWrite} className="contents"><ContactField value={b.may_contact} form={RECORD} /></fieldset>
              <div><label className="label" htmlFor="cs_followup">CS follow-up (clear when done)</label>
                <textarea id="cs_followup" name="cs_followup" form={RECORD} defaultValue={b.cs_followup ?? ''} rows={2} disabled={!canWrite} className="input" /></div>
              <div>
                <h3 className="font-medium">Contact log</h3>
                {canWrite && (
                  <form action={A.addLog.bind(null, id, 'cs')} className="mt-2 grid sm:grid-cols-2 gap-2 items-end">
                    <div><label className="label" htmlFor="cs-date">Date</label><input id="cs-date" type="date" name="entry_date" defaultValue={today} className="input" /></div>
                    <div><label className="label" htmlFor="cs-type">Type</label><select id="cs-type" name="type" className="input">{Object.entries(CS_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                    <div className="sm:col-span-2 grid grid-cols-[1fr_auto] gap-2 items-end">
                      <div><label className="label" htmlFor="cs-body">Contact made</label><input id="cs-body" name="body" required maxLength={2000} className="input" /></div>
                      <button className="btn">Add contact</button>
                    </div>
                  </form>
                )}
                <LogList rows={csLog} who={who} />
              </div>
              <div>
                <h3 className="font-medium">Add-ons</h3>
                <ul className="mt-2 grid gap-1.5">
                  {b.addons.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center gap-2">
                      <span>{a.name}</span><span className={`chip ${a.state === 'confirmed' ? 'chip-ok' : 'chip-warn'}`}>{a.state === 'confirmed' ? `Confirmed ${fmtDate(a.confirmed_on)}` : 'Requested'}</span>
                      {canWrite && a.state === 'requested' && <form action={A.confirmAddon.bind(null, id, a.id)}><button className="btn !min-h-8 !px-3 text-sm">Confirm</button></form>}
                    </li>
                  ))}
                  {!b.addons.length && <li className="text-muted text-sm">None</li>}
                </ul>
                {canWrite && (
                  <form action={A.addAddon.bind(null, id)} className="mt-3 flex gap-2 items-end">
                    <div className="grow"><label className="label" htmlFor="addon-name">Request an add-on</label>
                      {addonChoices.length ? (
                        <select id="addon-name" name="name" required defaultValue="" className="input">
                          <option value="" disabled>Choose an add-on</option>
                          {addonChoices.map((o) => <option key={o.id} value={o.name}>{o.name}</option>)}
                        </select>
                      ) : <input id="addon-name" name="name" required className="input" />}</div>
                    <button className="btn">Add</button>
                  </form>
                )}
              </div>
            </section>
          </div>
          {canWrite && <p className="text-xs text-muted mt-3">Ops owner, contact permission and CS follow-up save with the booking: use the save bar that appears when you change them.</p>}
        </TabPanel>

        <TabPanel id="notes">
          {canWrite && (
            <ActionForm key={noteRows.length} id="note-form" action={A.addNote.bind(null, id)}>
              <div className="grid md:grid-cols-[11rem_1fr] gap-x-2 gap-y-3 items-start">
              <div><label className="label" htmlFor="note-cat">Category</label><select id="note-cat" name="category" className="input">{Object.entries(NOTE_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <div><label className="label" htmlFor="note-body">Note</label><textarea id="note-body" name="body" rows={2} required maxLength={5000} aria-describedby="note-help" className="input field-sizing-content" /></div>
              <p id="note-help" className="md:col-start-2 text-xs text-muted">Notes cannot be edited or removed once added. Everyone on the team can read them.</p>
              <StaffPicker people={team.map((u) => ({ id: u.id, name: u.display_name, job: [u.id === b.sales_agent_id && 'Sales', u.id === b.ops_owner_id && 'Ops'].filter(Boolean).join(' and ') || undefined }))} destination={destinationLabel(b.destination)} />
              </div>
            </ActionForm>
          )}
          <div className={canWrite ? 'mt-5' : ''}>
            <NotesList categories={Object.entries(NOTE_CATEGORY)} notes={noteRows.map((n) => ({ id: n.id, category: n.category, categoryLabel: NOTE_CATEGORY[n.category] ?? n.category, body: n.body, meta: `${n.author_id ? who(n.author_id) : 'Insightly sync'} · ${fmtDateTime(n.created_at)}` }))} />
          </div>
        </TabPanel>

        <TabPanel id="issues">
          <div className="flex items-center justify-between gap-3">
            <p className="text-muted text-xs">Client issues logged against this booking.</p>
            {canWrite && <Link href={`/complaints?booking=${id}#new`} className="btn">Log an issue</Link>}
          </div>
          <ul className="mt-3 grid gap-2">
            {issueRows.map((i) => (
              <li key={i.id} className="py-3 first:pt-0 border-t border-line first:border-t-0">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{i.client_name}</span><span className="text-muted">{fmtDate(i.contact_date)} · {CHANNEL_LABEL[i.channel]} · handled by {i.handled_by ?? 'not recorded'}</span>
                  {i.resolved_date ? <span className="chip chip-ok">Resolved {fmtDate(i.resolved_date)}</span> : <span className="chip chip-warn">Open</span>}
                </div>
                <p className="mt-1 whitespace-pre-wrap break-words">{i.summary}</p>
              </li>
            ))}
            {!issueRows.length && <li className="text-muted">No issues logged.</li>}
          </ul>
        </TabPanel>

        <TabPanel id="messages">
          <p className="text-muted text-xs">Messages the CS desk has recorded for this booking. They are added on the CS desk.</p>
          {csMsgs.error ? <p role="alert" className="mt-3 chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">Could not load the messages. Reload the page to try again.</p> : (
            <ul className="mt-3 grid gap-2">
              {csRows.map((m) => (
                <li key={m.id} className="py-3 first:pt-0 border-t border-line first:border-t-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{messageName(m)}</span><span className="text-muted">{m.client_name} · {who(m.done_by)} · <span title={fmtBothZones(m.done_at)}>{fmtShortTime(m.done_at)}</span></span>
                    {m.state === 'skipped' && <span className="chip">Not sent: {m.reason}</span>}
                  </div>
                  {m.reply && <p className="mt-1 whitespace-pre-wrap break-words">{m.reply}</p>}
                </li>
              ))}
              {!csRows.length && <li className="text-muted">No messages recorded.</li>}
            </ul>
          )}
        </TabPanel>

        <TabPanel id="history">
          <div className="grid gap-5">
            <section aria-label="Status" className="tile-inset">
              {canWrite
                ? <StatusBox status={b.status} label={STATUS_LABEL[b.status]} options={Object.entries(STATUS_LABEL)} needsReason={[...STATUS_NEEDS_REASON]} action={A.setStatus.bind(null, id)}
                    locked={locked && ownedKeys.has('status') ? 'Follows Insightly. Change it there, or ask an admin.' : undefined} />
                : <p className="text-sm">Status <span className="chip ml-1">{STATUS_LABEL[b.status]}</span></p>}
            </section>
            <section aria-labelledby="hist-h">
              <h2 id="hist-h" className="font-semibold mb-2">Change history <span className="text-muted font-normal tabular-nums">({histItems.length})</span></h2>
              <HistoryList rows={histItems} />
            </section>
            {Object.keys(b.legacy).length > 0 && (
              <details><summary className="cursor-pointer text-muted">Imported values with no field yet</summary>
                <dl className="mt-2 grid gap-1">{Object.entries(b.legacy).map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
              </details>
            )}
            {perms.has('admin.delete') && (
              <section aria-labelledby="danger-h" className="danger-zone flex flex-wrap items-center gap-3">
                <div className="grow"><h2 id="danger-h" className="font-semibold text-bad">Danger zone</h2><p className="text-sm text-muted">Deleting removes the booking and everything on it. If the trip is off, change the status instead.</p></div>
                <a href={`/bookings/${id}?${new URLSearchParams({ ...(tab ? { tab } : {}), ...(ret ? { ret } : {}), delete: '1' })}`} className="btn btn-danger">Delete permanently</a>
              </section>
            )}
          </div>
        </TabPanel>
      </Tabs>
    </div>
  )
}

function LogList({ rows, who }: { rows: Log[]; who: (id: string | null) => string }) {
  return (
    <ul className="mt-3 grid gap-2">
      {rows.map((l) => (
        <li key={l.id} className="border-l-2 border-line pl-3">
          <p className="text-xs text-muted">{fmtDate(l.entry_date)} · {who(l.author_id)}{l.type && ` · ${CS_TYPE[l.type]}`}</p>
          <p className="whitespace-pre-wrap">{l.body}</p>
        </li>
      ))}
      {!rows.length && <li className="text-muted">No entries.</li>}
    </ul>
  )
}
