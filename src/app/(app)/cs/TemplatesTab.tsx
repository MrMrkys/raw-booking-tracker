import type { SupabaseClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { ConfirmButton } from '@/components/BookingBits'
import { ListToolbar, NewButton } from '@/components/ListToolbar'
import { Modal, ModalCancel } from '@/components/Modal'
import { subjectsOf, type CsTemplate } from '@/lib/cs'
import { deleteTemplate, saveTemplate } from './actions'
import { LetterText } from './LetterText'
import { csHref, Pills } from './parts'

const GROUPS = [['welcome', 'Welcome'], ['thanks', 'Thank you'], ['recommendation', 'Recommendations'], ['other', 'Other']] as const
const NO_ROUTE = 'No route'

/** Lower case with the accents off, so "leon" finds León. */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export async function TemplatesTab({ sb, sp, canManage }: { sb: SupabaseClient; sp: Record<string, string | undefined>; canManage: boolean }) {
  const reco = sp.group === 'recommendation'
  const route = reco ? sp.route : undefined
  const base: Record<string, string> = { tab: 'templates', group: reco ? 'recommendation' : 'general', ...(route ? { route } : {}) }
  const q = typeof sp.q === 'string' ? sp.q.trim() : ''
  const href = (p: Record<string, string> = {}) => `/cs?${new URLSearchParams({ ...base, ...(q ? { q } : {}), ...p })}`

  let query = sb.from('cs_templates').select('*')
  if (!canManage) query = query.eq('active', true)
  const { data, error } = await query.order('name').order('id')
  const all = (data ?? []) as CsTemplate[]
  const found = q ? all.filter((t) => [t.name, t.route, t.town, t.body].some((v) => v && plain(v).includes(plain(q)))) : all
  const inGroupOf = (r: boolean) => found.filter((t) => (t.kind === 'recommendation') === r)
  const rows = inGroupOf(reco).filter((t) => !route || (t.route ?? NO_ROUTE) === route)
  const routeNames = [...new Set(inGroupOf(true).map((t) => t.route ?? NO_ROUTE))].sort()
  const editing = all.find((t) => t.id === sp.edit)

  const item = (t: CsTemplate) => (
    <details key={t.id} className="card p-4">
      <summary className="cursor-pointer break-words font-medium">{t.name}{!t.active && <> <span className="chip">Inactive</span></>}</summary>
      <div className="mt-4 grid gap-4">
        <LetterText subjects={subjectsOf(t.subject)} body={t.body} />
        {canManage && (
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Link href={href({ edit: t.id })} scroll={false} prefetch={false} aria-label={`Edit ${t.name}`} className="btn">Edit</Link>
            <form><input type="hidden" name="id" value={t.id} /><ConfirmButton formAction={deleteTemplate} className="btn btn-danger" confirm={`Delete ${t.name}? This cannot be undone.`}>Delete<span className="sr-only"> {t.name}</span></ConfirmButton></form>
          </div>
        )}
      </div>
    </details>
  )

  return (
    <>
      <Pills label="Kind of letter" items={[['General', 'general', false], ['Recommendation', 'recommendation', true]].map(([text, g, on]) => ({ text: text as string, href: csHref({ tab: 'templates', group: g as string, q }), on: on === reco, n: error ? null : inGroupOf(on as boolean).length }))} />
      {reco && <Pills label="Route" items={[{ text: 'All routes', href: csHref({ ...base, q, route: undefined }), on: !route }, ...routeNames.map((x) => ({ text: x, href: csHref({ ...base, q, route: x }), on: route === x, n: inGroupOf(true).filter((t) => (t.route ?? NO_ROUTE) === x).length }))]} />}
      <ListToolbar action="/cs" hidden={base} q={q} searchLabel="Search templates" placeholder="Search templates"
        newButton={canManage && <NewButton href={href({ new: '1' })} label="New template" />} />

      {canManage && !error && (sp.new || sp.edit) && (
        sp.new ? <Modal title="New template" closeHref={href()}><TemplateForm /></Modal>
        : editing ? <Modal title={`Edit ${editing.name}`} closeHref={href()}><TemplateForm t={editing} /></Modal>
        : <Modal title="Templates" closeHref={href()}><p>This template is no longer here.</p></Modal>
      )}

      {error ? <p role="alert" className="chip chip-bad !rounded-md !px-3 !py-2 !text-sm !whitespace-normal">Could not load the templates. Reload the page to try again.</p>
      : !rows.length ? <p className="card p-8 text-center text-muted">{q ? 'No templates match.' : 'No templates yet.'}</p>
      : GROUPS.map(([kind, label]) => {
        const inGroup = rows.filter((t) => t.kind === kind)
        if (!inGroup.length) return null
        const routes = kind === 'recommendation' ? [...new Set(inGroup.map((t) => t.route ?? NO_ROUTE))].sort() : []
        return (
          <section key={kind} aria-labelledby={`group-${kind}`} className="grid gap-3">
            <h2 id={`group-${kind}`} className="font-semibold">{label}</h2>
            {kind !== 'recommendation' ? inGroup.map(item) : routes.map((r) => (
              <div key={r} className="grid gap-2">
                <h3 className="text-sm text-muted">{r}</h3>
                {inGroup.filter((t) => (t.route ?? NO_ROUTE) === r).map(item)}
              </div>
            ))}
          </section>
        )
      })}
    </>
  )
}

function TemplateForm({ t }: { t?: CsTemplate }) {
  return (
    <form action={saveTemplate} className="modal-form">
      <input type="hidden" name="id" value={t?.id ?? ''} />
      <div><label className="label" htmlFor="name">Name</label><input id="name" name="name" required defaultValue={t?.name} className="input" /></div>
      <div><label className="label" htmlFor="kind">Group</label>
        <select id="kind" name="kind" defaultValue={t?.kind ?? 'welcome'} className="input">{GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div><label className="label" htmlFor="codes">Trip codes</label><input id="codes" name="codes" defaultValue={t?.codes.join(', ')} aria-describedby="match-hint" className="input" /></div>
      <div><label className="label" htmlFor="words">Words in the trip name</label><input id="words" name="words" defaultValue={t?.words.join(', ')} aria-describedby="match-hint" className="input" /></div>
      <p id="match-hint" className="full text-sm text-muted">These decide which trips get a welcome or thank you. Trip codes are how the code starts, such as JPK. Words are looked for in the trip name. Put commas between them. A letter with neither goes to every trip that has no closer match.</p>
      <div><label className="label" htmlFor="route">Route (recommendations)</label><input id="route" name="route" defaultValue={t?.route ?? ''} className="input" /></div>
      <div><label className="label" htmlFor="town">Town (recommendations)</label><input id="town" name="town" defaultValue={t?.town ?? ''} className="input" /></div>
      <div className="full"><label className="label" htmlFor="subject">Subject (optional)</label><textarea id="subject" name="subject" rows={2} defaultValue={t?.subject ?? ''} aria-describedby="subject-hint" className="input" />
        <p id="subject-hint" className="mt-1 text-sm text-muted">To offer a choice of subjects, leave an empty line between them.</p></div>
      <div className="full"><label className="label" htmlFor="body">Message</label><textarea id="body" name="body" rows={12} required defaultValue={t?.body} aria-describedby="body-hint" className="input" />
        <p id="body-hint" className="mt-1 text-sm text-muted">[First Name] and [PI Agent First Name] are filled in automatically.</p></div>
      <label className="full flex items-center gap-2 min-h-11"><input type="checkbox" name="active" value="1" defaultChecked={t?.active ?? true} />Active (staff can see and use it)</label>
      <div className="modal-actions"><ModalCancel /><button className="btn btn-primary">Save</button></div>
    </form>
  )
}
