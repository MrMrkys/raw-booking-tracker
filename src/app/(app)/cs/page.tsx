import { BarChart3, FileText, ListChecks, MessageSquareText, MessageSquareWarning, Timer, Upload } from 'lucide-react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { HelpLink } from '@/components/HelpLink'
import { windowEnd } from '@/lib/cs'
import { manilaToday } from '@/lib/issues'
import { requireUser } from '@/lib/session'
import { DailyTab } from './DailyTab'
import { LogTab } from './LogTab'
import { csHref, LoadError, type Sp } from './parts'
import { ReportsTab } from './ReportsTab'
import { TemplatesTab } from './TemplatesTab'
import { TriageTab } from './TriageTab'
import { WorkTab } from './WorkTab'

const TABS = [['daily', 'Daily tasks', ListChecks], ['log', 'Notification log', MessageSquareText], ['triage', 'Triage', MessageSquareWarning], ['work', 'Daily productivity', Timer], ['templates', 'Templates', FileText], ['reports', 'Reports', BarChart3]] as const
export type Counts = { daily: Record<'welcome' | 'thanks' | 'camino', { today: number; overdue: number }>; log: number; triage: number; work: number; templates: number }
export type Options = Partial<Record<'log_person' | 'log_route' | 'log_type' | 'triage_route' | 'triage_by' | 'triage_to' | 'work_type' | 'list_person', string[] | null>> & { work_person?: [string, number, number][] | null }

export default async function CsDesk({ searchParams }: { searchParams: Promise<Sp> }) {
  const sp = await searchParams
  const { sb, me, perms } = await requireUser()
  if (!perms.has('cs.desk')) redirect('/no-access')
  const tab = TABS.find(([k]) => k === sp.tab)?.[0] ?? 'daily'
  const today = manilaToday(), end = windowEnd(today)
  const needsOptions = !['templates', 'reports'].includes(tab)
  const [countRes, optionRes, userRes] = await Promise.all([
    sb.rpc('cs_counts', { p_today: today, p_end: end }),
    needsOptions ? sb.rpc('cs_options') : null,
    needsOptions ? sb.from('app_users').select('display_name').eq('active', true).order('display_name') : null,
  ])
  const counts = countRes.error ? null : (countRes.data as Counts)
  const options = (optionRes?.data ?? {}) as Options
  const users = (userRes?.data ?? []).map((u) => u.display_name as string).filter(Boolean)
  const kinds = Object.values(counts?.daily ?? {})
  const sum = (k: 'today' | 'overdue') => kinds.reduce((n, x) => n + x[k], 0)
  const card: Record<(typeof TABS)[number][0], { n?: number; sub: string; warn?: boolean }> = {
    daily: { n: sum('today'), sub: sum('overdue') ? `to do, ${sum('overdue')} overdue` : 'to do', warn: sum('overdue') > 0 },
    log: { n: counts?.log, sub: 'logged' }, triage: { n: counts?.triage, sub: 'open', warn: !!counts?.triage }, work: { n: counts?.work, sub: 'not done' },
    templates: { n: counts?.templates, sub: 'letters' }, reports: { sub: 'Numbers and charts' },
  }
  const props = { sb, sp, options, users, today, me: me.display_name }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="page-title">CS desk</h1>
        <HelpLink topic="cs" label="CS desk" />
        {perms.has('cs.manage') && <Link href="/cs/upload" className="btn ml-auto"><Upload size={16} aria-hidden />Upload sheet</Link>}
      </div>
      <nav aria-label="CS desk view" className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6 sm:gap-[var(--gap-bento)]">
        {TABS.map(([k, label, Icon]) => {
          const c = card[k]
          return (
            <Link key={k} href={csHref({ tab: k })} scroll={false} aria-current={k === tab ? 'page' : undefined} className="tile dash-card grid content-start gap-1 max-sm:!px-3 max-sm:!py-2.5">
              <span className="flex items-center gap-2 text-sm"><Icon size={16} aria-hidden className="shrink-0" />{label}</span>
              {k === 'reports' ? <span className="text-sm text-muted">{c.sub}</span>
              : !counts ? <span className="text-sm text-bad">Could not load</span>
              : <span className="flex flex-wrap items-baseline gap-x-2"><span className="text-2xl font-bold tabular-nums leading-none">{(c.n ?? 0).toLocaleString('en-AU')}</span><span className={`text-xs ${c.warn ? 'text-warn' : 'text-muted'}`}>{c.sub}</span></span>}
            </Link>
          )
        })}
      </nav>
      {(optionRes?.error || userRes?.error) && <LoadError what="the filter choices" />}
      {tab === 'daily' && <DailyTab {...props} end={end} counts={counts} />}
      {tab === 'log' && <LogTab {...props} />}
      {tab === 'triage' && <TriageTab {...props} />}
      {tab === 'work' && <WorkTab {...props} />}
      {tab === 'templates' && <TemplatesTab sb={sb} sp={sp} canManage={perms.has('cs.manage')} />}
      {tab === 'reports' && <ReportsTab sb={sb} sp={sp} today={today} />}
    </div>
  )
}
