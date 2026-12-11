import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { ConfirmButton } from '@/components/BookingBits'
import { IconLink } from '@/components/IconActions'
import { FilterDateRange, FilterGrid, FilterSelect, ListToolbar } from '@/components/ListToolbar'
import { Modal, ModalCancel } from '@/components/Modal'
import { DAILY_LABEL, dailyKey, fillText, lettersFor, orLike, pageNumber, pairNights, parseItemKey, readFilters, sheetKey, STATUS_LABEL, subjectsOf, type CsTemplate, type DailyKind, type DailyRow } from '@/lib/cs'
import { daysBetween } from '@/lib/dates'
import { fmtDate, leadName, plural } from '@/lib/format'
import { markSent, putBack, saveListRow, skipItem, undoList } from './actions'
import { LetterText } from './LetterText'
import type { Counts, Options } from './page'
import { asOptions, Combo, csHref, Empty, LoadError, merge, Pager, Pills, SIZE, type Sp } from './parts'

const LINKS = 50 // bookings listed under "no end date"
const WHEN = [['today', 'Today'], ['overdue', 'Overdue'], ['done', 'Completed'], ['all', 'All dates']] as const
const CHIP: Record<string, string> = { todo: 'chip-accent', done: 'chip-ok' }
const isOpen = (r: DailyRow) => r.status === 'todo' || r.status === 'unrecorded'
type NoEnd = { id: string; trip_code: string | null; travellers: { is_lead: boolean; first_name: string; surname: string }[] }

export async function DailyTab({ sb, sp, options, users, today, end, me, counts }: { sb: SupabaseClient; sp: Sp; options: Options; users: string[]; today: string; end: string; me: string; counts: Counts | null }) {
  const kind = (Object.hasOwn(DAILY_LABEL, sp.kind ?? '') ? sp.kind : 'welcome') as DailyKind
  const when = WHEN.find(([k]) => k === sp.when)?.[0] ?? 'today'
  const all = when === 'all', dated = all || when === 'done'
  const f = readFilters(sp, { q: 'text', route: 'text', person: 'text', ...(all ? { status: Object.keys(STATUS_LABEL) } : {}), ...(dated ? { from: 'day', to: 'day' } as const : {}) })
  const base = { tab: 'daily', kind, when }
  const before = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10)
  const range = dated ? { from: f.from ?? null, to: f.to ?? null, status: all ? f.status ?? null : 'done' } : { from: when === 'today' ? today : null, to: when === 'today' ? end : before, status: 'todo' }

  const query = (head: boolean) => {
    let q = sb.rpc('cs_daily', {}, head ? { count: 'exact', head } : undefined).eq('kind', kind)
    if (range.from) q = q.gte('due', range.from)
    if (range.to) q = q.lte('due', range.to)
    if (range.status) q = q.eq('status', range.status)
    if (f.route) q = f.route === 'none' ? q.is('route', null) : q.eq('route', f.route)
    if (f.person) q = q.eq('person', f.person)
    if (f.q) q = q.or(orLike(['client', 'reference', 'code', 'tour', 'town', 'supplier'], f.q))
    return q
  }
  const asked = sp.msg ?? sp.edit
  const sheet = sheetKey(asked), raw = parseItemKey(asked)
  // Counted first, because the API refuses a page past the end. A missing count is a failure, never 0.
  const [countRes, routeRes, letterRes, itemRes, nextRes, noEndRes] = await Promise.all([
    query(true),
    sb.rpc('cs_routes', { p_kind: kind, p_from: range.from, p_to: range.to, p_status: range.status }),
    sb.from('cs_templates').select('*').eq('active', true).order('name'),
    sheet ? sb.rpc('cs_daily').eq('src', 'sheet').eq('id', sheet).limit(1) : raw ? sb.rpc('cs_daily').eq('src', 'raw').eq('kind', raw.kind).eq('id', raw.traveller_id).limit(1) : null,
    when === 'today' ? sb.rpc('cs_daily').eq('kind', kind).eq('status', 'todo').gt('due', end).order('due').limit(1) : null,
    kind === 'thanks' ? sb.from('bookings').select('id,trip_code,travellers(is_lead,first_name,surname)', { count: 'exact' }).eq('status', 'won').is('trip_end_date', null).lte('trip_start_date', today).order('trip_start_date').limit(LINKS) : null,
  ])
  const total = countRes.error ? null : countRes.count
  const page = pageNumber(sp.page, total ?? 0, SIZE)
  const listRes = total ? await query(false).order('due', { ascending: when !== 'done' }).order('client').order('id').range((page - 1) * SIZE, page * SIZE - 1) : null
  const rows = (listRes?.data ?? []) as DailyRow[]
  const refs = [...new Set(rows.flatMap((r) => (r.kind === 'camino' && r.reference ? [r.reference] : [])))]
  const nightRes = refs.length ? await sb.from('cs_list').select('id,reference,due,status,town').eq('kind', 'camino').in('reference', refs) : null
  const pairs = pairNights((nightRes?.data ?? []) as Pick<DailyRow, 'id' | 'reference' | 'due' | 'status' | 'town'>[])
  const letters = letterRes.error ? null : (letterRes.data as CsTemplate[])
  const routes = (routeRes.data ?? []) as { route: string; n: number }[]
  const item = (itemRes?.data as DailyRow[] | null | undefined)?.[0]
  const href = (p: Sp) => csHref({ ...base, ...f, page: page > 1 ? String(page) : undefined, ...p })
  const pick = (p: Sp) => csHref({ ...base, ...f, ...p })
  const close = href({})
  const bad = [...(total === null || listRes?.error ? ['the list'] : []), ...(routeRes.error ? ['the routes'] : []), ...(letters ? [] : ['the letters']), ...(nightRes?.error ? ['the paired nights'] : []), ...(nextRes?.error ? ['the next date'] : []), ...(noEndRes?.error ? ['the bookings with no end date'] : [])]
  const next = (nextRes?.data as DailyRow[] | null | undefined)?.[0]
  const overdue = counts?.daily[kind].overdue ?? 0
  const noEnd = (noEndRes?.data ?? []) as NoEnd[], noEndCount = noEndRes?.count ?? 0
  const filtered = Object.keys(f).length > 0
  const people = merge(users, options.list_person)

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <Pills label="Kind of message" items={(Object.keys(DAILY_LABEL) as DailyKind[]).map((k) => ({ text: DAILY_LABEL[k], href: csHref({ tab: 'daily', kind: k, when }), on: k === kind, n: when === 'today' || when === 'overdue' ? counts?.daily[k][when] : null }))} />
        <Pills label="When" items={WHEN.map(([k, text]) => ({ text, href: csHref({ ...base, when: k, q: f.q, person: f.person }), on: k === when, n: k === 'overdue' ? counts?.daily[kind].overdue : undefined }))} />
        <DateForm base={base} f={f} all={all} dated={dated} />
      </div>
      {(routes.length > 1 || f.route) && <Pills label="Route" items={[{ text: 'All routes', href: pick({ route: undefined }), on: !f.route }, ...routes.map((r) => ({ text: r.route || 'No route', href: pick({ route: r.route || 'none' }), on: f.route === (r.route || 'none'), n: r.n }))]} />}
      <ListToolbar action="/cs" hidden={{ ...base, route: f.route, from: f.from, to: f.to }} q={f.q} searchLabel="Search client, reference or tour" placeholder="Search client, reference or tour" activeFilters={['person', 'status'].filter((k) => f[k]).length}>
        <FilterGrid>
          <FilterSelect name="person" label="Person" value={f.person} options={asOptions(options.list_person ?? [])} />
          {all && <FilterSelect name="status" label="Status" value={f.status} options={Object.entries(STATUS_LABEL)} />}
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={csHref(base)} className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>

      {asked && (
        itemRes?.error ? <Modal title="CS desk" closeHref={close}><p role="alert">Could not load this. Close it and try again.</p></Modal>
        : !item ? <Modal title="CS desk" closeHref={close}><p>This is no longer here.</p></Modal>
        : sp.msg ? <MessagePopup r={item} letters={letters} agent={me} close={close} />
        : <EditPopup r={item} people={people} close={close} />
      )}
      {bad.length > 0 && <LoadError what={bad.join(', ')} />}

      {noEndCount > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">{plural(noEndCount, 'booking')} {noEndCount === 1 ? 'has' : 'have'} no end date, so no thank you is due</summary>
          <ul className="mt-2 grid gap-1">
            {noEnd.map((b) => <li key={b.id}><Link href={`/bookings/${b.id}`} className="underline text-accent">{leadName(b)}</Link>{b.trip_code && <span className="text-muted"> {b.trip_code}</span>}</li>)}
          </ul>
          {noEndCount > noEnd.length && <p className="mt-2 text-muted">Showing the first {noEnd.length} of {noEndCount}</p>}
        </details>
      )}

      {total !== null && !listRes?.error && (
        <div className="card overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead><tr><th className="th">Date</th><th className="th">Client</th><th className="th">{kind === 'camino' ? 'Stay' : 'Trip'}</th><th className="th">Reference</th><th className="th">Status</th><th className="th">By</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const k = dailyKey(r), pair = r.kind === 'camino' ? pairs.get(r.id) : undefined
                return (
                  <tr key={`${k}${r.message_id ?? ''}`} className="row-hover">
                    <td className="td whitespace-nowrap">{fmtDate(r.due)}{r.status === 'todo' && r.due < today && <> <span className="chip chip-warn">{plural(daysBetween(r.due, today), 'day')} late</span></>}</td>
                    <td className="td stack-full break-words">{r.booking_id ? <Link href={`/bookings/${r.booking_id}`} className="underline text-accent">{r.client}</Link> : r.client}</td>
                    <td className="td break-words">{r.kind === 'camino' ? <>{r.town}<br /><span className="text-xs text-muted">{r.supplier}</span></> : <>{r.route}{r.tour && <><br /><span className="text-xs text-muted">{r.tour}</span></>}</>}
                      {pair && isOpen(r) && <><br /><span className="chip !whitespace-normal">Send with {pair.town}, {fmtDate(pair.due)}</span></>}</td>
                    <td className="td break-words">{r.reference ?? r.code ?? <span className="text-muted">None</span>}</td>
                    <td className="td"><span className={`chip whitespace-nowrap ${CHIP[r.status] ?? ''}`}>{STATUS_LABEL[r.status]}</span>{isOpen(r) && letters && !lettersFor(r, letters).length && <> <span className="chip whitespace-nowrap">No template</span></>}{r.notes && <p className="mt-1 line-clamp-2 max-w-60 break-words text-xs text-muted">{r.notes}</p>}</td>
                    <td className="td">{r.person}</td>
                    <td className="td stack-full">
                      <div className="flex flex-wrap items-center justify-end gap-1 md:flex-nowrap">
                        {r.status !== 'none' && <Link href={href({ msg: k })} scroll={false} prefetch={false} aria-label={`View message for ${r.client}`} className="btn whitespace-nowrap">View message</Link>}
                        {isOpen(r) && <form action={markSent}><input type="hidden" name="key" value={k} /><button aria-label={`Mark done for ${r.client}`} className="btn whitespace-nowrap">Mark done</button></form>}
                        {r.status === 'done' && (r.src === 'sheet' || r.message_id) && <form>
                          <input type="hidden" name={r.src === 'sheet' ? 'token' : 'id'} value={r.src === 'sheet' ? `list:${r.id}:todo:` : r.message_id!} />
                          <ConfirmButton formAction={r.src === 'sheet' ? undoList : putBack} className="btn whitespace-nowrap" confirm={`Move ${r.client} back to To do?${r.due < today ? ' It will show under Overdue.' : ''} What RAW recorded when it was marked done, including any reply, is deleted.`}>Move back to To do</ConfirmButton></form>}
                        <IconLink href={href({ edit: k })} label={`Edit ${r.client}`} icon="edit" />
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!rows.length && (filtered ? <Empty cols={7} text="" clear={csHref(base)} /> : (
                <tr><td className="td empty" colSpan={7}>
                  <p>{when === 'today' ? 'Nothing due today.' : when === 'overdue' ? 'Nothing overdue.' : when === 'done' ? 'Nothing completed yet.' : 'Nothing here yet.'}</p>
                  {next && <p>Next: {fmtDate(next.due)}.</p>}
                  {when === 'today' && overdue > 0 && <p><Link href={pick({ when: 'overdue' })} className="underline text-accent">{overdue} overdue</Link></p>}
                </td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total !== null && <Pager page={page} total={total} what="row" href={(p) => href({ page: p })} />}
    </>
  )
}

/** Due dates, always in view. Today and Overdue have their own dates, so choosing some there shows All dates. */
function DateForm({ base, f, all, dated }: { base: { tab: string; kind: string; when: string }; f: Record<string, string>; all: boolean; dated: boolean }) {
  const keep = { ...base, when: dated ? base.when : 'all', q: f.q, route: f.route, person: f.person, status: all ? f.status : undefined }
  return (
    <form method="get" action="/cs" aria-label="Filter by due date" className="flex flex-wrap items-end gap-2">
      {Object.entries(keep).map(([k, v]) => v && <input key={k} type="hidden" name={k} value={v} />)}
      <FilterDateRange label="Due date" from={f.from} to={f.to} className="max-w-full" />
      <button className="btn">Show dates</button>
      {(f.from || f.to) && <Link href={csHref(keep)} scroll={false} className="btn">Clear dates</Link>}
    </form>
  )
}

const titleOf = (r: DailyRow) => `${r.kind === 'camino' ? `${r.town} recommendation` : DAILY_LABEL[r.kind]} for ${r.client}`

function MessagePopup({ r, letters, agent, close }: { r: DailyRow; letters: CsTemplate[] | null; agent: string; close: string }) {
  const fill = (t: string) => fillText(t, r.first_name ?? r.client.split(/\s+/)[0], agent)
  const matches = letters ? lettersFor(r, letters) : []
  return (
    <Modal title={titleOf(r)} closeHref={close}>
      <div className="grid gap-6">
        {!letters && <p role="alert">Could not load the letters. Close this and try again.</p>}
        {letters && !matches.length && <p>No letter matches this yet.</p>}
        {matches.map((t) => {
          const subjects = subjectsOf(t.subject).map(fill), body = fill(t.body)
          const left = [...new Set([...subjects, body].flatMap((x) => x.left))]
          return (
            <section key={t.id} aria-labelledby={`letter-${t.id}`} className="grid gap-4">
              <h3 id={`letter-${t.id}`} className="font-semibold">{t.name}</h3>
              {left.length > 0 && <p className="text-sm text-warn">Still to fill in: {left.join(', ')}</p>}
              <LetterText subjects={subjects.map((x) => x.text)} body={body.text} />
            </section>
          )
        })}
        <form action={markSent} className="modal-actions">
          <input type="hidden" name="key" value={dailyKey(r)} />
          <ModalCancel />{isOpen(r) && <button className="btn btn-primary">Mark done</button>}
        </form>
      </div>
    </Modal>
  )
}

function EditPopup({ r, people, close }: { r: DailyRow; people: string[]; close: string }) {
  if (r.src === 'sheet') return (
    <Modal title={titleOf(r)} closeHref={close}>
      <form action={saveListRow} className="modal-form">
        <input type="hidden" name="id" value={r.id} />
        <div><label className="label" htmlFor="status">Status</label>
          <select id="status" name="status" defaultValue={r.status} className="input">{Object.entries(STATUS_LABEL).filter(([k]) => ['todo', 'done', 'skip', 'duplicate', r.status].includes(k)).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div><label className="label" htmlFor="reference">Reference</label><input id="reference" name="reference" defaultValue={r.reference ?? ''} maxLength={100} className="input" /></div>
        <Combo name="person" label="By" value={r.person} options={people} />
        <div className="full"><label className="label" htmlFor="notes">Notes</label><textarea id="notes" name="notes" rows={3} maxLength={5000} defaultValue={r.notes ?? ''} className="input" /></div>
        <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Save</button></div>
      </form>
    </Modal>
  )
  if (r.message_id) return (
    <Modal title={titleOf(r)} closeHref={close}>
      <div className="grid gap-4">
        <p>{r.status === 'done' ? `Done by ${r.person ?? 'someone'}.` : `Marked Do not send by ${r.person ?? 'someone'}: ${r.notes}`}</p>
        <form className="modal-actions"><input type="hidden" name="id" value={r.message_id} /><ModalCancel />
          <ConfirmButton formAction={putBack} className="btn btn-danger" confirm={`Put ${titleOf(r)} back on the list? Its record, its log row and any reply are deleted.`}>Put back on the list</ConfirmButton></form>
      </div>
    </Modal>
  )
  return (
    <Modal title={titleOf(r)} closeHref={close}>
      <form action={skipItem} className="modal-form">
        <input type="hidden" name="key" value={dailyKey(r)} />
        <div className="full"><label className="label" htmlFor="reason">Reason</label><textarea id="reason" name="reason" rows={2} required maxLength={500} className="input" /></div>
        <label className="full flex items-center gap-2 min-h-11"><input type="checkbox" name="whole" value="1" />Every traveller on this booking</label>
        <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Do not send</button></div>
      </form>
    </Modal>
  )
}
