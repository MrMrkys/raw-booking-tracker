import Link from 'next/link'
import { redirect } from 'next/navigation'
import { DashboardDestination } from '@/components/DashboardDestination'
import { HelpLink } from '@/components/HelpLink'
import { IconLink } from '@/components/IconActions'
import { Modal, ModalCancel } from '@/components/Modal'
import { CS_LABEL, fillText, itemKey, parseItemKey, sentFilters, subjectsOf, templatesFor, windowEnd, type CsTemplate, type DueItem } from '@/lib/cs'
import { daysBetween } from '@/lib/dates'
import { destinationLabel, parseListDest } from '@/lib/destination'
import { fmtDate, leadName, plural } from '@/lib/format'
import { manilaToday } from '@/lib/issues'
import { requireUser } from '@/lib/session'
import { markSent, skipItem } from './actions'
import { LetterText } from './LetterText'
import { SentTab } from './SentTab'
import { TemplatesTab } from './TemplatesTab'

const LIMIT = 200 // rows listed on a tab
const LINKS = 50 // bookings listed under "no end date"
const TABS = [['today', 'Today'], ['overdue', 'Overdue'], ['sent', 'Sent'], ['templates', 'Templates']] as const
type Tab = (typeof TABS)[number][0]
type DueTab = Extract<Tab, 'today' | 'overdue'>
type NoEnd = { id: string; trip_code: string | null; travellers: { is_lead: boolean; first_name: string; surname: string }[] }

const clientName = (i: DueItem) => `${i.first_name} ${i.surname}`.trim()

export default async function CsDesk({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const { sb, me, perms } = await requireUser()
  if (!perms.has('cs.desk')) redirect('/no-access')
  const tab: Tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? 'today'
  const dest = parseListDest(sp.dest) ?? 'all'
  const sent = tab === 'sent'
  const dueTab = tab === 'today' || tab === 'overdue'
  const href = (p: Record<string, string>) => {
    const { tab: t, dest: d, ...popup } = { tab, dest, ...p }
    return `/cs?${new URLSearchParams({ tab: t, ...(d !== 'all' ? { dest: d } : {}), ...popup })}`
  }
  const today = manilaToday()
  const end = windowEnd(today)
  const key = !dueTab ? null : parseItemKey(sp.msg ?? sp.edit)

  const due = (t: DueTab) => {
    let q = sb.rpc('cs_due', { p_to: end }, { count: 'exact', head: t !== tab })
    q = t === 'today' ? q.gte('due', today) : q.lt('due', today)
    if (dest !== 'all') q = q.eq('destination', dest)
    return q.order('due').order('surname').order('traveller_id').limit(LIMIT)
  }
  let nextQ = sb.rpc('cs_due', { p_to: '9999-12-31' }).gt('due', end)
  let noEndQ = sb.from('bookings').select('id,trip_code,travellers(is_lead,first_name,surname)', { count: 'exact' }).eq('status', 'won').is('trip_end_date', null).lte('trip_start_date', today)
  if (dest !== 'all') {
    nextQ = nextQ.eq('destination', dest)
    noEndQ = noEndQ.eq('destination', dest)
  }
  const [todayRes, overdueRes, nextRes, letterRes, noEndRes, itemRes, userRes] = await Promise.all([
    due('today'), due('overdue'),
    !dueTab ? null : nextQ.order('due').limit(1),
    !dueTab ? null : sb.from('cs_templates').select('*').eq('active', true).in('kind', ['welcome', 'thanks']).order('name'),
    !dueTab ? null : noEndQ.order('trip_start_date').limit(LINKS),
    key ? sb.rpc('cs_due', { p_to: end }).eq('kind', key.kind).eq('traveller_id', key.traveller_id).limit(1) : null,
    sent ? sb.from('app_users').select('id,display_name').order('display_name') : null,
  ])
  // A failed count can come back with no error at all, so a missing count is treated as a failure, never as 0.
  const counts: Partial<Record<Tab, number | null>> = { today: todayRes.count, overdue: overdueRes.count }
  const list = !dueTab ? null : tab === 'today' ? todayRes : overdueRes
  const rows = (list?.data ?? []) as DueItem[]
  const total = counts[tab] ?? null
  const listOk = !!list && !list.error && total !== null
  const users = userRes?.data ?? []
  const letters = !letterRes || letterRes.error ? null : ((letterRes.data ?? []) as CsTemplate[])
  const noEnd = (noEndRes?.data ?? []) as NoEnd[]
  const noEndCount = noEndRes?.count ?? 0
  const next = (nextRes?.data as DueItem[] | null)?.[0]
  const failed = [
    ...(!dueTab || listOk ? [] : ['the messages due']),
    ...TABS.flatMap(([k, label]) => (k !== tab && counts[k] === null ? [`the ${label} count`] : [])),
    ...(!dueTab || letters ? [] : ['the letters']),
    ...(nextRes?.error && tab === 'today' ? ['the next due date'] : []),
    ...(noEndRes?.error ? ['the bookings with no end date'] : []),
    ...(userRes?.error ? ['the staff names'] : []),
  ]
  const item = (itemRes?.data as DueItem[] | null | undefined)?.[0]
  const close = href({})

  return (
    <div className="grid gap-4">
      <div className="relative flex flex-wrap items-center gap-3">
        <h1 className="page-title">CS desk</h1>
        <HelpLink topic="cs" label="CS desk" />
        {tab !== 'templates' && <DashboardDestination dest={dest === 'all' ? 'camino' : dest} scope={dest === 'all' ? 'all' : 'one'} pick={(id) => href({ ...(sent ? sentFilters(sp, users.map((u) => u.id)) : {}), dest: id })} />}
      </div>
      <nav aria-label="CS desk view" className="flex gap-1 rounded-[var(--radius-pill)] glass p-1 w-fit max-w-full overflow-x-auto">
        {TABS.map(([k, label]) => {
          const on = tab === k
          return (
            <Link key={k} href={href({ tab: k })} aria-current={on ? 'page' : undefined}
              className={`shrink-0 inline-flex items-center gap-2 min-h-10 px-3.5 rounded-[var(--radius-pill)] text-sm whitespace-nowrap transition-colors ${on ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold' : 'text-muted hover:text-ink hover:bg-[var(--hover)]'}`}>
              {label}{counts[k] != null && <span className="chip !py-0 tabular-nums">{counts[k]}</span>}
            </Link>
          )
        })}
      </nav>

      {dueTab && (sp.msg ?? sp.edit) && (
        itemRes?.error ? <Modal title="CS desk" closeHref={close}><p role="alert">Could not load this message. Close this and try again.</p></Modal>
        : !item ? <Modal title="CS desk" closeHref={close}><p>This is no longer due.</p></Modal>
        : sp.msg ? <MessagePopup item={item} letters={letters} agent={me.display_name} close={close} />
        : (
          <Modal title={`${CS_LABEL[item.kind]} for ${clientName(item)}`} closeHref={close}>
            <form action={skipItem} className="modal-form">
              <input type="hidden" name="key" value={itemKey(item)} />
              <div className="full"><label className="label" htmlFor="reason">Reason</label><textarea id="reason" name="reason" rows={2} required maxLength={500} className="input" /></div>
              <label className="full flex items-center gap-2 min-h-11"><input type="checkbox" name="whole" value="1" />Every traveller on this booking</label>
              <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Do not send</button></div>
            </form>
          </Modal>
        )
      )}

      {failed.length > 0 && <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">Could not load {failed.join(', ')}. Reload the page to try again.</p>}

      {noEndCount > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted">{plural(noEndCount, 'booking')} {noEndCount === 1 ? 'has' : 'have'} no end date, so no thank you is due</summary>
          <ul className="mt-2 grid gap-1">
            {noEnd.map((b) => <li key={b.id}><Link href={`/bookings/${b.id}`} className="underline text-accent">{leadName(b)}</Link>{b.trip_code && <span className="text-muted"> {b.trip_code}</span>}</li>)}
          </ul>
          {noEndCount > noEnd.length && <p className="mt-2 text-muted">Showing the first {noEnd.length} of {noEndCount}</p>}
        </details>
      )}

      {listOk && total > rows.length && <p className="text-sm text-muted">Showing the first {rows.length} of {total}</p>}

      {listOk && (
        <div className="card overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead><tr><th className="th">Due</th><th className="th">Client</th><th className="th">Destination</th><th className="th">Message</th><th className="th">Trip</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const k = itemKey(r), name = clientName(r)
                return (
                  <tr key={k} className="row-hover">
                    <td className="td whitespace-nowrap">{fmtDate(r.due)}{tab === 'overdue' && <> <span className="chip chip-warn">{plural(daysBetween(r.due, today), 'day')} late</span></>}</td>
                    <td className="td stack-full"><Link href={`/bookings/${r.booking_id}`} className="underline text-accent">{name}</Link></td>
                    <td className="td">{destinationLabel(r.destination)}</td>
                    <td className="td whitespace-nowrap">{CS_LABEL[r.kind]}{letters && !templatesFor(r, letters).length && <> <span className="chip">No template</span></>}</td>
                    <td className="td whitespace-nowrap">{r.trip_code ?? <span className="text-muted">No trip code</span>}</td>
                    <td className="td stack-full">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Link href={href({ msg: k })} scroll={false} prefetch={false} aria-label={`View message for ${name}`} className="btn whitespace-nowrap">View message</Link>
                        <form action={markSent}><input type="hidden" name="key" value={k} /><button aria-label={`Mark sent for ${name}`} className="btn whitespace-nowrap">Mark sent</button></form>
                        <IconLink href={href({ edit: k })} label={`Edit message for ${name}`} icon="edit" />
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!rows.length && (
                <tr><td className="td empty" colSpan={6}>
                  {tab === 'overdue' ? 'Nothing overdue.' : <>
                    <p>Nothing due today.</p>
                    {next && <p>Next: {fmtDate(next.due)}.</p>}
                    {!!counts.overdue && <p><Link href={href({ tab: 'overdue' })} className="underline text-accent">{counts.overdue} overdue</Link></p>}
                  </>}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {sent && <SentTab sb={sb} sp={sp} dest={dest} users={users} />}
      {tab === 'templates' && <TemplatesTab sb={sb} sp={sp} canManage={perms.has('cs.manage')} />}
    </div>
  )
}

function MessagePopup({ item, letters, agent, close }: { item: DueItem; letters: CsTemplate[] | null; agent: string; close: string }) {
  const fill = (t: string) => fillText(t, item.first_name, agent)
  const matches = letters ? templatesFor(item, letters) : []
  return (
    <Modal title={`${CS_LABEL[item.kind]} for ${clientName(item)}`} closeHref={close}>
      <div className="grid gap-6">
        {!letters && <p role="alert">Could not load the letters. Close this and try again.</p>}
        {letters && !matches.length && <p>No letter matches this trip yet.</p>}
        {matches.map((t) => {
          const subjects = subjectsOf(t.subject).map(fill), body = fill(t.body)
          const left = [...new Set([...subjects, body].flatMap((f) => f.left))]
          return (
            <section key={t.id} aria-labelledby={`letter-${t.id}`} className="grid gap-4">
              <h3 id={`letter-${t.id}`} className="font-semibold">{t.name}</h3>
              {left.length > 0 && <p className="text-sm text-warn">Still to fill in: {left.join(', ')}</p>}
              <LetterText subjects={subjects.map((x) => x.text)} body={body.text} />
            </section>
          )
        })}
        <form action={markSent} className="modal-actions">
          <input type="hidden" name="key" value={itemKey(item)} />
          <ModalCancel /><button className="btn btn-primary">Mark sent</button>
        </form>
      </div>
    </Modal>
  )
}
