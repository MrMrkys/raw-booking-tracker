import { BookOpen, Clock, FileText, Keyboard, LayoutDashboard, ListChecks, ListTodo, Megaphone, MessageSquareText, MessageSquareWarning, ShieldCheck, type LucideIcon } from 'lucide-react'
import type { Metadata } from 'next'
import { HelpSearch } from '@/components/HelpSearch'
import { APP_NAME } from '@/components/LegalPage'
import { URGENT_DAYS } from '@/lib/outstanding'

// Same icons as the sidebar, so each help tile points back at the page it explains.
const ICON: Record<string, LucideIcon> = { dashboard: LayoutDashboard, bookings: ListChecks, booking: FileText, issues: MessageSquareWarning, cs: MessageSquareText, bulletin: Megaphone, tasks: ListTodo, admin: ShieldCheck }
const SHORTCUTS: [string[], string][] = [[['?'], 'Show every shortcut, on any page'], [['/'], 'Search the list'], [['N'], 'Start a new booking or issue'], [['G', 'B'], 'Go to Opportunities']]

export const metadata: Metadata = { title: `Help · ${APP_NAME}` }

const GLOSSARY: [string, string][] = [
  ['VT reference', 'The booking’s number in Vuetrip, such as VT40123. Leave it blank until the booking exists in Vuetrip; the app shows “Awaiting” until then.'],
  ['Trip code', 'The tour code ending in the start date, for example ESC1SL_2027.09.02. The app warns if the date in the code and the trip start differ.'],
  ['Open', 'A booking that is still being sold. It counts in lists and the dashboard.'],
  ['WON', 'A confirmed booking (from Insightly). Open and WON are the “current” bookings.'],
  ['LOST, Abandoned, Suspended', 'Closed bookings. Moving a booking to one of these needs a reason, kept as a note. They drop out of the default lists.'],
  ['Outstanding', 'Everything still to do on a booking, worded as a job: “Confirm hotel reservation”, “Collect the final payment”, “Confirm add-on: Bike hire”, “Do the CS follow-up”.'],
  ['Due', `An outstanding item inside its lead time before the trip. It shows in orange once the trip is ${URGENT_DAYS} days away or has started.`],
  ['Lead time', 'How many days before the trip an item becomes due (for example Paid in full at 90 days). Admins change these in Settings.'],
  ['Ops and CS', 'Operations (suppliers, logistics) and Customer Service (contact with the client during and after the trip, and add-ons).'],
  ['From Insightly: check', 'Insightly changed a field the app also holds. Insightly wins on its own fields; the change is kept in the booking’s history.'],
  ['Destination', 'The walk you are working on. Lists and counts show that destination only; change it from the bar at the top of a list.'],
]

const SECTIONS: { id: string; title: string; body: string[] }[] = [
  { id: 'dashboard', title: 'Dashboard', body: ['The cards at the top are buttons: each shows a count, and choosing one shows that view below.', 'Needs attention is the list to open first: current bookings whose trip has not started and that have something due. It is split into Starting within 14 days and Coming up.', 'You start on All destinations each time you sign in. Use the menu beside the title to choose a destination. It switches the whole app; All destinations changes the dashboard only.', 'Departures by month shows trips starting in each month, with this month darkest. Select a bar to open those bookings.', 'Where our clients are shows WON clients worldwide: All Clients (trips not yet finished) or On route this month (trips starting this month). Drag the globe to spin it, and select a label or a table row to list that destination\'s clients. The map opens on the destination you are working on and colours only its countries; with All destinations it faces Australia and colours them all, by continent. There, select Europe to zoom in to Camino, UK, ALPS and Italy.'] },
  { id: 'bookings', title: 'Opportunities', body: ['The tabs above the list are saved views (My bookings, Needs attention and so on). My bookings starts at today; use “Show departed trips” above the list to see earlier ones. Months narrow the list to trips starting in that month.', 'Search finds a name, VT reference or trip code. The filter button adds route, status, Sales agent, Ops owner, payment and outstanding filters.', 'Admins can tick bookings and reassign the Sales agent or Ops owner in one go. The message that follows has an Undo button for 15 seconds.'] },
  { id: 'booking', title: 'A booking', body: ['The header shows the status, the people looking after it and the next step.', 'Booking details and Special requests save together with the Save button at the bottom. Travellers save as soon as you leave a field.', 'Checklist rows save on their own: pick a status, or type a note and click away. Each row shows when it was last saved.', 'If a save fails, nothing you typed is lost: the message says what to fix and the cursor goes to that field.'] },
  { id: 'issues', title: 'Client issues', body: ['Log a complaint or concern against a booking. An open issue turns orange after 7 days.', 'Mark it resolved with the tick, or reopen it if it comes back.'] },
  { id: 'cs', title: 'CS desk', body: ['Each card at the top opens one part of the desk, and the text beside its number says what it counts.', 'Daily tasks lists the welcome letter due on a trip’s first day, the thank you due on its last day, and the Camino town recommendations. Today is what is due now (on a Friday, the weekend too), Overdue is what was missed, Completed is what was marked done, and All dates is everything. Choose due dates beside them to see one day or a range. Dates are Manila dates.', 'View message opens the letter with the client’s name and yours filled in. What is left to fill in by hand is highlighted. RAW does not send it: copy it, send it yourself, then choose Mark done.', 'Mark done also adds the task to Daily productivity and, for Welcome and Camino, to the Notification log. Use Undo in the message that follows, or Move back to To do under Completed, to take all of it back.', 'Send with means two nights in a row for one booking: send them together.', 'Use the pencil to change a status, reference or note, or to mark a trip Do not send. To put one back, find it under All dates.', 'Not recorded means the old sheet did not say whether it was sent. It does not count as overdue.', 'Notification log records every message sent. Add several references at once, one per line, and add the client’s reply with the pencil.', 'Triage holds issues passed to another team. An issue is open until you choose Mark resolved, and Reopen opens it again. Choose Raised at the top of the list to switch between newest and oldest first.', 'Daily productivity lists the work logged. Choose Today, Yesterday, Last 7 days or This month to see just those dates; choose it again to see everything.', 'Templates holds the letters. Anyone on the desk can read them; only admins can edit them. If no letter matches a trip, the row says No template, and Mark done still works.', 'Reports shows one report at a time for the dates you choose.', 'Admins bring in the Google Sheet with Upload sheet. Uploading it again is safe: rows edited in RAW are left alone and nothing is deleted.', '“Welcome letter sent” on a booking is a different letter and is not linked to this desk.', 'Each booking’s Messages tab shows what was recorded for it, read-only.'] },
  { id: 'bulletin', title: 'Bulletin', body: ['Dates to book early, avoid or that are blacked out on each route, so sales and operations see the same calendar.'] },
  { id: 'tasks', title: 'Tasks', body: ['Jobs one person gives another, with a priority and a due date. My tasks shows what is assigned to you; overdue tasks show in orange, like anything else that needs action now.', 'The bell shows your open tasks for the destination you are working in, on every page.', 'Use Assign people under a booking note to give someone a task. Only people on that destination’s team can be given its tasks.'] },
  { id: 'admin', title: 'Admin', body: ['Users and roles: add a person before they first sign in with their rawtravel.com Google account.', 'Teams, on the Users page, are the destinations where someone can be given tasks or tagged in notes.', 'Reassign moves many bookings from one person to another. Settings holds lead times and the add-on list. Backups run every night.'] },
]

/** Help: what each page is for, the words the app uses, keyboard shortcuts and how times are shown. */
export default function Help() {
  return (
    <div className="grid gap-[var(--gap-bento)] w-full">
      <h1 className="page-title">Help</h1>
      <HelpSearch />
      {/* Sticky glass jump bar (like the booking tabs), so any topic is one click away while reading. */}
      <nav id="help-jump" aria-label="On this page" className="seg glass overflow-x-auto md:flex-wrap md:sticky md:top-3 md:z-20 [scrollbar-width:thin]">
        {[...SECTIONS.map((s) => [s.id, s.title]), ['glossary', 'Words we use'], ['shortcuts', 'Keyboard shortcuts'], ['times', 'Times and time zones']].map(([id, t]) => <a key={id} href={`#${id}`} className="seg-item">{t}</a>)}
      </nav>

      <div id="help-content" className="bento">
        {SECTIONS.map((s) => {
          const Icon = ICON[s.id]
          const last = s.id === 'admin' // 7 topics: the odd one out spans the row instead of leaving a hole
          return (
            <section key={s.id} id={s.id} data-help-group aria-labelledby={`h-${s.id}`} className={`tile scroll-mt-6 md:scroll-mt-24 ${last ? '' : 'md:col-span-6 xl:col-span-4'}`}>
              <h2 id={`h-${s.id}`} className="tile-title !text-base"><span className="grid size-8 place-items-center rounded-[var(--radius-md)] bg-accent-soft text-accent"><Icon size={17} aria-hidden /></span>{s.title}</h2>
              <ul className={`mt-3 grid gap-x-8 gap-y-2 list-disc pl-5 marker:text-muted ${last ? 'md:grid-cols-2' : ''}`}>{s.body.map((t) => <li key={t} data-help-item>{t}</li>)}</ul>
            </section>
          )
        })}

        <section id="glossary" data-help-group aria-labelledby="h-glossary" className="tile scroll-mt-6 md:scroll-mt-24">
          <h2 id="h-glossary" className="tile-title !text-base"><span className="grid size-8 place-items-center rounded-[var(--radius-md)] bg-accent-soft text-accent"><BookOpen size={17} aria-hidden /></span>Words we use</h2>
          <dl className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{GLOSSARY.map(([k, v]) => <div key={k} data-help-item className="tile-inset"><dt className="font-semibold">{k}</dt><dd className="mt-0.5 text-muted">{v}</dd></div>)}</dl>
        </section>

        <section id="shortcuts" data-help-group aria-labelledby="h-shortcuts" className="tile lg:col-span-5 scroll-mt-6 md:scroll-mt-24">
          <h2 id="h-shortcuts" className="tile-title !text-base"><span className="grid size-8 place-items-center rounded-[var(--radius-md)] bg-accent-soft text-accent"><Keyboard size={17} aria-hidden /></span>Keyboard shortcuts</h2>
          <dl className="mt-3 grid grid-cols-[max-content_1fr] items-center gap-x-4 gap-y-2.5">
            {SHORTCUTS.map(([keys, what]) => (
              <div key={what} data-help-item className="contents">
                <dt className="flex items-center gap-1.5">{keys.map((k, i) => <span key={k} className="contents">{i > 0 && <span className="text-xs text-muted">then</span>}<kbd className="chip !text-ink font-mono !px-2.5">{k}</kbd></span>)}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="times" data-help-group aria-labelledby="h-times" className="tile lg:col-span-7 scroll-mt-6 md:scroll-mt-24">
          <h2 id="h-times" className="tile-title !text-base"><span className="grid size-8 place-items-center rounded-[var(--radius-md)] bg-accent-soft text-accent"><Clock size={17} aria-hidden /></span>Times and time zones</h2>
          <p data-help-item className="mt-3 text-muted max-w-[68ch]">Trip dates are calendar dates and mean the same everywhere. Times (when something was saved or arrived) are shown in Sydney time and labelled “Sydney”; point at one to see the Manila time too. New client issues default to today’s date in Manila.</p>
        </section>
      </div>
    </div>
  )
}
