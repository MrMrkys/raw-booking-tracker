import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { ConfirmButton } from '@/components/BookingBits'
import { IconLink } from '@/components/IconActions'
import { FilterDateRange, FilterGrid, FilterSelect, ListToolbar, NewButton } from '@/components/ListToolbar'
import { Modal, ModalCancel } from '@/components/Modal'
import { CS_LABEL, likeText, messageName, pageNumber, sentFilters, UUID } from '@/lib/cs'
import { DESTINATIONS, destinationLabel, type DestinationId } from '@/lib/destination'
import { fmtBothZones, fmtDate, fmtShortTime, plural } from '@/lib/format'
import { manilaToday } from '@/lib/issues'
import { addMessage, putBack, saveReply } from './actions'

const SIZE = 50 // messages on a page
const COLS = 'id,kind,type,state,reason,booking_id,traveller_id,client_name,destination,message_date,reply,done_by,done_at'
type Row = { id: string; kind: keyof typeof CS_LABEL; type: string | null; state: 'sent' | 'skipped'; reason: string | null; booking_id: string | null; traveller_id: string | null
  client_name: string; destination: string | null; message_date: string; reply: string | null; done_by: string; done_at: string }

export async function SentTab({ sb, sp, dest, users }: { sb: SupabaseClient; sp: Record<string, string | undefined>; dest: DestinationId | 'all'; users: { id: string; display_name: string }[] }) {
  const f = sentFilters(sp, users.map((u) => u.id))
  const base = { tab: 'sent', ...(dest !== 'all' ? { dest } : {}) }
  const query = (head: boolean) => {
    let q = sb.from('cs_messages').select(COLS, head ? { count: 'exact', head } : undefined)
    if (dest !== 'all') q = q.eq('destination', dest)
    if (f.q) q = q.ilike('client_name', likeText(f.q))
    if (f.kind) q = q.eq('kind', f.kind)
    if (f.who) q = q.eq('done_by', f.who)
    if (f.from) q = q.gte('done_at', `${f.from}T00:00:00+08:00`) // Manila days
    if (f.to) q = q.lte('done_at', `${f.to}T23:59:59.999999+08:00`)
    if (f.reply) q = f.reply === 'yes' ? q.not('reply', 'is', null) : q.is('reply', null)
    return q
  }
  // Counted first, because the API refuses a page past the end. A missing count is a failure, never 0.
  const [countRes, editRes] = await Promise.all([
    query(true),
    sp.edit && UUID.test(sp.edit) ? sb.from('cs_messages').select(COLS).eq('id', sp.edit).maybeSingle() : null,
  ])
  const total = countRes.error ? null : countRes.count
  const page = pageNumber(sp.page, total ?? 0, SIZE)
  const listRes = total ? await query(false).order('done_at', { ascending: false }).order('id').range((page - 1) * SIZE, page * SIZE - 1) : null
  const rows = (listRes?.data ?? []) as Row[]
  const failed = total === null || !!listRes?.error
  const pages = Math.ceil((total ?? 0) / SIZE)
  const editing = editRes?.data as Row | null | undefined
  const href = (p: Record<string, string> = {}) => `/cs?${new URLSearchParams({ ...base, ...f, ...(page > 1 ? { page: String(page) } : {}), ...p })}`
  const by = (id: string) => users.find((u) => u.id === id)?.display_name ?? 'Someone'
  const goesBack = !!editing && editing.kind !== 'other' && !!editing.traveller_id

  return (
    <>
      <ListToolbar action="/cs" hidden={base} q={f.q} searchLabel="Search client" placeholder="Search client" activeFilters={Object.keys(f).filter((k) => k !== 'q').length}
        newButton={<NewButton href={href({ add: '1' })} label="Add message" />}>
        <FilterGrid>
          <FilterSelect name="kind" label="Message" value={f.kind} options={Object.entries(CS_LABEL)} />
          <FilterSelect name="who" label="By" value={f.who} options={users.map((u) => [u.id, u.display_name] as const)} />
          <FilterSelect name="reply" label="Reply" value={f.reply} options={[['yes', 'Replied'], ['no', 'No reply']]} />
          <FilterDateRange label="Sent (Manila date)" from={f.from} to={f.to} className="col-span-2" />
          <div className="flex gap-2"><button className="btn btn-primary">Apply</button><Link href={`/cs?${new URLSearchParams(base)}`} className="btn">Clear</Link></div>
        </FilterGrid>
      </ListToolbar>

      {sp.add && (
        <Modal title="Add message" closeHref={href()}>
          <form action={addMessage} className="modal-form">
            <div className="full"><label className="label" htmlFor="type">What was sent</label><input id="type" name="type" required maxLength={100} placeholder="Weather advisory" className="input" /></div>
            <div className="full"><label className="label" htmlFor="client_name">Client name or email</label><input id="client_name" name="client_name" required className="input" /></div>
            <div><label className="label" htmlFor="destination">Destination (optional)</label>
              <select id="destination" name="destination" defaultValue={dest === 'all' ? '' : dest} className="input"><option value="">None</option>{DESTINATIONS.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
            <div><label className="label" htmlFor="message_date">Date</label><input id="message_date" name="message_date" type="date" required defaultValue={manilaToday()} className="input" /></div>
            <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Add message</button></div>
          </form>
        </Modal>
      )}

      {sp.edit && !sp.add && (
        editRes?.error ? <Modal title="CS desk" closeHref={href()}><p role="alert">Could not load this message. Close this and try again.</p></Modal>
        : !editing ? <Modal title="CS desk" closeHref={href()}><p>This message is no longer here.</p></Modal>
        : (
          <Modal title={`${messageName(editing)} for ${editing.client_name}`} closeHref={href()}>
            <form action={saveReply} className="modal-form">
              <input type="hidden" name="id" value={editing.id} />
              <div className="full"><label className="label" htmlFor="reply">Reply</label><textarea id="reply" name="reply" rows={4} maxLength={5000} defaultValue={editing.reply ?? ''} className="input" /></div>
              <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Save</button></div>
            </form>
            <form className="mt-4">
              <input type="hidden" name="id" value={editing.id} />
              <ConfirmButton formAction={putBack} className="btn btn-danger"
                confirm={goesBack ? `Put ${messageName(editing)} for ${editing.client_name} back on the list? This record and any reply on it are deleted.` : `Delete ${messageName(editing)} for ${editing.client_name}? This cannot be undone.`}>
                {goesBack ? 'Put back on the list' : 'Delete'}
              </ConfirmButton>
            </form>
          </Modal>
        )
      )}

      {failed ? <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">Could not load the sent messages. Reload the page to try again.</p> : (
        <div className="card overflow-x-auto">
          <table className="stack-table w-full text-sm">
            <thead><tr><th className="th">Sent</th><th className="th">Client</th><th className="th">Destination</th><th className="th">Message</th><th className="th">By</th><th className="th">Reply</th><th className="th text-right">Actions</th></tr></thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className="row-hover">
                  <td className="td whitespace-nowrap" title={fmtBothZones(m.done_at)}>{fmtShortTime(m.done_at)}<br /><span className="text-xs text-muted">{m.kind === 'other' ? 'Dated' : 'Due'} {fmtDate(m.message_date)}</span></td>
                  <td className="td stack-full break-words">{m.booking_id ? <Link href={`/bookings/${m.booking_id}`} className="underline text-accent">{m.client_name}</Link> : m.client_name}</td>
                  <td className="td">{m.destination && destinationLabel(m.destination)}</td>
                  <td className="td break-words">{messageName(m)}{m.state === 'skipped' && <> <span className="chip whitespace-nowrap">Not sent</span><br /><span className="text-xs text-muted">{m.reason}</span></>}</td>
                  <td className="td whitespace-nowrap">{by(m.done_by)}</td>
                  <td className="td stack-full min-w-48">{m.reply ? <p className="line-clamp-2 break-words">{m.reply}</p> : <span className="text-muted">No reply</span>}</td>
                  <td className="td stack-full"><div className="flex justify-end"><IconLink href={href({ edit: m.id })} label={`Edit message for ${m.client_name}`} icon="edit" /></div></td>
                </tr>
              ))}
              {!rows.length && <tr><td className="td empty" colSpan={7}>{Object.keys(f).length || dest !== 'all' ? 'No messages match.' : 'Nothing sent yet.'}</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {!failed && pages > 1 && (
        <nav aria-label="Pages" className="flex flex-wrap items-center justify-end gap-3 text-sm">
          <span className="mr-auto text-muted">{plural(total ?? 0, 'message')}</span>
          {page > 1 && <Link href={href({ page: String(page - 1) })} className="btn">Previous</Link>}
          <span>Page {page} of {pages}</span>
          {page < pages && <Link href={href({ page: String(page + 1) })} className="btn">Next</Link>}
        </nav>
      )}
    </>
  )
}
