import { HelpLink } from '@/components/HelpLink'
import { AlertTriangle, ArrowUpRight, CalendarDays, Check, ChevronLeft, CircleCheck, PhoneOff, UsersRound } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChecklistRow, ConfirmButton, TabJump } from '@/components/BookingBits'
import { BookingSection, RequestsSection } from '@/components/BookingFields'
import { BookingForm } from '@/components/BookingForm'
import { Modal, ModalCancel } from '@/components/Modal'
import { TabPanel, Tabs } from '@/components/Tabs'
import { CHECKLIST, CONTACT_LABEL, defaultStatus, isOpenItem, statusesFor, CS_TYPE, MILESTONES, NOTE_CATEGORY, ROOM_LABEL, STATUS_LABEL } from '@/lib/domain'
import { BOOKING_SELECT, fetchAddonOptions, fetchLeads, fetchRefs } from '@/lib/data'
import { fmtBothZones, fmtDate, fmtDateTime, fmtShortTime, leadName, todayISO } from '@/lib/format'
import { isUrgent, outstandingItems, paxWarning, tripCodeDateWarning } from '@/lib/outstanding'
import { CHANNEL_LABEL } from '@/lib/issues'
import { requireUser } from '@/lib/session'
import type { Booking } from '@/lib/types'
import * as A from '../actions'

type Note = { id: string; category: keyof typeof NOTE_CATEGORY; body: string; author_id: string | null; created_at: string }
type Log = { id: string; kind: 'ops' | 'cs'; entry_date: string; type: keyof typeof CS_TYPE | null; body: string; author_id: string | null; created_at: string }
type Hist = { id: number; table_name: string; action: string; field: string | null; old_value: string | null; new_value: string | null; changed_by: string | null; changed_at: string }

export default async function BookingPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; saved?: string; tab?: string; ret?: string; delete?: string }> }) {
  const { id } = await params
  const { error, saved, tab, ret, delete: askDelete } = await searchParams
  const backHref = ret && /^\/bookings(\?[^\s#]*)?$/.test(ret) ? ret : '/bookings'
  const { sb, me, perms } = await requireUser()
  const [{ data }, { routes, users }, notes, logs, hist, issues, leads, addonOptions] = await Promise.all([
    sb.from('bookings').select(BOOKING_SELECT).eq('id', id).maybeSingle<Booking>(),
    fetchRefs(sb),
    sb.from('notes').select('*').eq('booking_id', id).order('created_at', { ascending: false }),
    sb.from('log_entries').select('*').eq('booking_id', id).order('entry_date', { ascending: false }).order('created_at', { ascending: false }),
    sb.from('change_history').select('*').eq('booking_id', id).order('changed_at', { ascending: false }).limit(100),
    sb.from('complaints').select('id,client_name,contact_date,channel,summary,resolved_date,handled_by').eq('booking_id', id).order('contact_date', { ascending: false }),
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
  const histRows = ((hist.data ?? []) as Hist[]).filter((h) => h.field !== 'updated_at' && h.field !== 'updated_by')

  const save = canWrite && <div className="mt-4 pt-4 border-t border-line flex flex-wrap items-center gap-3"><button className="btn btn-primary">Save changes</button><span className="text-xs text-muted">Saves the Booking details and Special requests tabs together.</span></div>
  const tabs = [
    { id: 'travellers', label: 'Travellers', badge: b.travellers.length },
    { id: 'booking', label: 'Booking details' },
    { id: 'requests', label: 'Special requests' },
    { id: 'checklist', label: 'Checklist', badge: checklistOpen },
    { id: 'logs', label: 'Ops and CS' },
    { id: 'notes', label: 'Notes', badge: noteRows.length },
    { id: 'issues', label: 'Client issues', badge: issueRows.filter((i) => !i.resolved_date).length },
    { id: 'history', label: 'History and status' },
  ]

  return (
    <div className="grid gap-4 w-full">
      {askDelete && perms.has('admin.delete') && (
        <Modal title="Delete this booking permanently?" closeHref={`/bookings/${id}`}>
          <form action={A.deleteBooking.bind(null, id)} className="modal-form">
            <div className="full grid gap-3 text-sm">
              <p><strong>{leadName(b)}</strong> · <span className="font-mono">{b.vt_ref ?? 'no VT reference'}</span> · {route} · {fmtDate(b.trip_start_date)}</p>
              <p className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">This cannot be undone. It removes the booking with its {b.travellers.length} traveller{b.travellers.length === 1 ? '' : 's'}, checklist, notes, Ops and CS entries, change history and {issueRows.length === 0 ? 'any' : `its ${issueRows.length}`} linked client issue{issueRows.length === 1 ? '' : 's'}.</p>
              <p className="text-muted">If the trip is off, use <strong>Cancel booking</strong> instead. It keeps the record and the history.</p>
            </div>
            <div className="full"><label className="label" htmlFor="confirm_text">Type <span className="font-mono font-semibold">DELETE</span> to confirm</label><input id="confirm_text" name="confirm_text" autoComplete="off" required pattern="DELETE" title="Type DELETE in capital letters" className="input" /></div>
            <div className="modal-actions"><ModalCancel /><button className="btn btn-danger">Delete booking</button></div>
          </form>
        </Modal>
      )}
      <div><Link href={backHref} className="btn !min-h-9 inline-flex items-center gap-1"><ChevronLeft size={16} aria-hidden />Back to bookings</Link></div>

      {/* Bento summary: who and what (Identity), when (Departure), what to be careful about (Alerts),
          what to do next (Outstanding), who owns it (People), how far along it is (Trail). Same facts as before, grouped. */}
      <header className="bento">
        <section className="tile lg:col-span-8 grid content-start gap-4" aria-label="Booking">
          <div className="flex flex-wrap items-start gap-x-3 gap-y-2">
            <h1 className="text-2xl font-bold leading-tight">{leadName(b)}{b.travellers.length > 1 && <span className="text-muted font-semibold"> and {b.travellers.length - 1} more</span>} <HelpLink topic="booking" label="A booking" /></h1>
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
            <div><dt className="tile-label">Sales</dt><dd className="font-medium">{who(b.sales_agent_id)}</dd></div>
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
          <div className="grid gap-4">
            {b.travellers.map((t) => (
              <form key={t.id} action={A.updateTraveller.bind(null, id, t.id)} className="grid gap-3 pt-4 first:pt-0 border-t border-line first:border-t-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{t.first_name} {t.surname}</span>
                  {t.is_lead ? <span className="chip chip-ok">Lead passenger</span> : canWrite && <button formAction={A.setLead.bind(null, id, t.id)} formNoValidate className="btn !min-h-8">Make lead passenger</button>}
                </div>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                  <div><label className="label">First name</label><input name="first_name" defaultValue={t.first_name} className="input" disabled={!canWrite} /></div>
                  <div><label className="label">Surname</label><input name="surname" defaultValue={t.surname} className="input" disabled={!canWrite} /></div>
                  <div><label className="label">Room</label>
                    <select name="room_type" defaultValue={t.room_type ?? ''} className="input" disabled={!canWrite}><option value="">Not set</option>{Object.entries(ROOM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                  <div><label className="label">Dietary and medical</label><input name="dietary_medical" defaultValue={t.dietary_medical ?? ''} className="input" disabled={!canWrite} /></div>
                  <div><label className="label">Bike height</label><input name="bike_height" defaultValue={t.bike_height ?? ''} className="input" disabled={!canWrite} /></div>
                </div>
                {canWrite && (
                  <div className="flex gap-2">
                    <button className="btn">Save traveller</button>
                    {b.travellers.length > 1 && <ConfirmButton formAction={A.removeTraveller.bind(null, id, t.id)} confirm={`Remove ${t.first_name ?? 'this traveller'} from this booking?`} className="btn btn-danger">Remove</ConfirmButton>}
                  </div>
                )}
              </form>
            ))}
          </div>
          {canWrite && (
            <details className="mt-4">
              <summary className="btn inline-flex">+ Add traveller</summary>
              <form action={A.addTraveller.bind(null, id)} className="mt-3 rounded-[var(--radius-md)] bg-[var(--hover)] p-3 grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
                <div><label className="label">First name</label><input name="first_name" required className="input" /></div>
                <div><label className="label">Surname</label><input name="surname" required className="input" /></div>
                <div><label className="label">Room</label><select name="room_type" className="input"><option value="">Not set</option>{Object.entries(ROOM_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                <div><label className="label">Dietary and medical</label><input name="dietary_medical" className="input" /></div>
                <div><label className="label">Bike height</label><input name="bike_height" className="input" /></div>
                <div><button className="btn btn-primary">Add traveller</button></div>
              </form>
            </details>
          )}
        </TabPanel>

        <BookingForm action={A.updateBooking.bind(null, id)} canOverride={perms.has('admin.override_dates')}>
          <input type="hidden" name="expected" value={b.updated_at} />
          <fieldset disabled={!canWrite} className="contents">
            <TabPanel id="booking"><BookingSection b={b} routes={routes.filter((r) => r.destination === b.destination || r.id === b.route_id)} users={users} meId={me.id} canOverride={perms.has('admin.override_dates')} />{save}</TabPanel>
            <TabPanel id="requests"><RequestsSection b={b} />{save}</TabPanel>
          </fieldset>
        </BookingForm>

        <TabPanel id="checklist">
          {canWrite && <p className="text-xs text-muted mb-3">Changes save on their own: pick a status, or type a note and click away.</p>}
          <div className="grid gap-3">
            {CHECKLIST.map((c) => {
              const row = b.checklist_items.find((i) => i.item === c.key)
              return <ChecklistRow key={c.key} action={A.setChecklist.bind(null, id, c.key)} saved={row?.updated_at ? { text: fmtShortTime(row.updated_at), title: fmtBothZones(row.updated_at) } : undefined} label={c.label} status={row?.status ?? defaultStatus(c.kind)} note={row?.note ?? ''}
                options={Object.entries(statusesFor(c.kind))} disabled={!canWrite} />
            })}
          </div>
        </TabPanel>

        <TabPanel id="logs">
          {b.may_contact === 'no' && <p className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm mb-4">Do not contact this client</p>}
          <div className="grid md:grid-cols-2 gap-6">
            <section aria-label="Ops log">
              <h2 className="font-semibold">Ops log</h2>
              <p className="text-muted text-xs">Owner: {b.ops_owner_id ? who(b.ops_owner_id) : 'not assigned'}</p>
              {canWrite && (
                <form action={A.addLog.bind(null, id, 'ops')} className="mt-3 grid gap-2">
                  <input type="date" name="entry_date" defaultValue={today} aria-label="Date" className="input" />
                  <textarea name="body" rows={2} required aria-label="Ops log entry" placeholder="What happened" className="input" />
                  <div><button className="btn">Add entry</button></div>
                </form>
              )}
              <LogList rows={opsLog} who={who} />
            </section>
            <section aria-label="CS">
              <h2 className="font-semibold">CS team</h2>
              <p className="text-muted text-xs">{CONTACT_LABEL[b.may_contact]}{b.cs_followup && ` · Follow-up: ${b.cs_followup}`}</p>
              {canWrite && (
                <form action={A.addLog.bind(null, id, 'cs')} className="mt-3 grid gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" name="entry_date" defaultValue={today} aria-label="Date" className="input" />
                    <select name="type" aria-label="Type" className="input">{Object.entries(CS_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  </div>
                  <textarea name="body" rows={2} required aria-label="Contact log entry" placeholder="Contact made" className="input" />
                  <div><button className="btn">Add contact</button></div>
                </form>
              )}
              <LogList rows={csLog} who={who} />
              <h3 className="font-medium mt-4">Add-ons</h3>
              <ul className="mt-2 grid gap-1">
                {b.addons.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center gap-2">
                    <span>{a.name}</span><span className={`chip ${a.state === 'confirmed' ? 'chip-ok' : 'chip-warn'}`}>{a.state === 'confirmed' ? `Confirmed ${fmtDate(a.confirmed_on)}` : 'Requested'}</span>
                    {canWrite && a.state === 'requested' && <form action={A.confirmAddon.bind(null, id, a.id)}><button className="btn !min-h-7 !px-2">Confirm</button></form>}
                  </li>
                ))}
                {!b.addons.length && <li className="text-muted">None</li>}
              </ul>
              {canWrite && (
                <form action={A.addAddon.bind(null, id)} className="mt-3 flex gap-2">
                  {addonChoices.length ? (
                    <select name="name" required defaultValue="" aria-label="Add-on" className="input">
                      <option value="" disabled>Choose an add-on</option>
                      {addonChoices.map((o) => <option key={o.id} value={o.name}>{o.name}</option>)}
                    </select>
                  ) : <input name="name" required aria-label="Add-on name" placeholder="Add-on requested" className="input" />}
                  <button className="btn">Add</button>
                </form>
              )}
            </section>
          </div>
        </TabPanel>

        <TabPanel id="notes">
          <h2 className="font-semibold">Notes</h2>
          <p className="text-muted text-xs">Free-flow notes for this booking. Once saved, a note cannot be edited or removed. Everyone on the team can read them.</p>
          {canWrite && (
            <form action={A.addNote.bind(null, id)} className="mt-3 grid md:grid-cols-[160px_1fr_auto] gap-2 items-start">
              <select name="category" aria-label="Category" className="input">{Object.entries(NOTE_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <textarea name="body" rows={3} required maxLength={5000} aria-label="Note" placeholder="Write a note" className="input" />
              <button className="btn btn-primary">Save note (permanent)</button>
            </form>
          )}
          <ul className="mt-4 grid gap-3">
            {noteRows.map((n) => (
              <li key={n.id} className="border-l-2 border-line pl-3">
                <p className="text-xs text-muted">{NOTE_CATEGORY[n.category]} · {who(n.author_id)} · {fmtDateTime(n.created_at)}</p>
                <p className="whitespace-pre-wrap break-words">{n.body}</p>
              </li>
            ))}
            {!noteRows.length && <li className="text-muted">No notes yet.</li>}
          </ul>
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

        <TabPanel id="history">
          {canWrite && (
            <div className="flex flex-wrap gap-4 items-end pb-4 mb-4 border-b border-line">
              <form action={A.setStatus.bind(null, id)} className="flex flex-wrap gap-2 items-end">
                <div><label className="label" htmlFor="status">Status</label>
                  <select id="status" name="status" defaultValue={b.status} className="input">
                    {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select></div>
                <div><label className="label" htmlFor="reason">Reason (needed for LOST, Abandoned, Suspended)</label><input id="reason" name="reason" className="input" /></div>
                <button className="btn">Change status</button>
              </form>
              {perms.has('admin.delete') && (
                <a href={`/bookings/${id}?${new URLSearchParams({ ...(tab ? { tab } : {}), ...(ret ? { ret } : {}), delete: '1' })}`} className="btn btn-danger ml-auto">Delete permanently (admin)</a>
              )}
            </div>
          )}
          <h2 className="font-semibold">Change history ({histRows.length})</h2>
          <ul className="mt-3 grid gap-1 text-sm">
            {histRows.map((h) => (
              <li key={h.id}><span className="text-muted">{fmtDateTime(h.changed_at)} · {who(h.changed_by)} · </span>
                {h.table_name} {h.action.toLowerCase()}{h.field && <>: <b>{h.field}</b> {h.old_value ?? 'empty'} → {h.new_value ?? 'empty'}</>}</li>
            ))}
          </ul>
          {Object.keys(b.legacy).length > 0 && (
            <details className="mt-4"><summary className="cursor-pointer text-muted">Imported values with no field yet</summary>
              <dl className="mt-2 grid gap-1">{Object.entries(b.legacy).map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd>{v}</dd></div>)}</dl>
            </details>
          )}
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
