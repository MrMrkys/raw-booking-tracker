import type { Metadata } from 'next'
import { URGENT_DAYS } from '@/lib/outstanding'

export const metadata: Metadata = { title: 'Help · RAW Booking Tracker' }

const GLOSSARY: [string, string][] = [
  ['VT reference', 'The booking’s number in Vuetrip, such as VT40123. Leave it blank until the booking exists in Vuetrip; the app shows “Awaiting” until then.'],
  ['Trip code', 'The tour code ending in the start date, for example ESC1SL_2027.09.02. The app warns if the date in the code and the trip start differ.'],
  ['Open', 'A booking that is still being sold. It counts in lists and the dashboard.'],
  ['WON', 'A confirmed booking (from Insightly). Open and WON are the “current” bookings.'],
  ['LOST, Abandoned, Suspended', 'Closed bookings. Moving a booking to one of these needs a reason, kept as a note. They drop out of the default lists.'],
  ['Outstanding', 'Everything still open on a booking: checklist items, milestones such as Paid in full, add-ons to confirm and CS follow-ups.'],
  ['Due', `An outstanding item inside its lead time before the trip. It shows in orange once the trip is ${URGENT_DAYS} days away or has started.`],
  ['Lead time', 'How many days before the trip an item becomes due (for example Paid in full at 90 days). Admins change these in Settings.'],
  ['Ops and CS', 'Operations (suppliers, logistics) and Customer Service (contact with the client during and after the trip).'],
  ['From Insightly: check', 'Insightly changed a field the app also holds. Insightly wins on its own fields; the change is kept in the booking’s history.'],
  ['Destination', 'The walk you are working on. Lists and counts show that destination only; change it from the bar at the top of a list.'],
]

const SECTIONS: { id: string; title: string; body: string[] }[] = [
  { id: 'dashboard', title: 'Dashboard', body: ['Needs attention is the list to open first: current bookings whose trip has not started and that have something due.', 'The chart shows trips starting in each month by route. Select a bar to open those bookings.'] },
  { id: 'bookings', title: 'Bookings', body: ['The tabs above the list are saved views (My bookings, Needs attention and so on). Months narrow the list to trips starting in that month.', 'Search finds a name, VT reference or trip code. The filter button adds route, status, Sales agent, Ops owner, payment and outstanding filters.', 'Admins can tick bookings and reassign the Sales agent or Ops owner in one go.'] },
  { id: 'booking', title: 'A booking', body: ['The header shows the status, the people looking after it and the next step.', 'Booking details and Special requests save together with the Save button at the bottom. Travellers save one at a time.', 'Checklist rows save on their own: pick a status, or type a note and click away. Each row shows when it was last saved.', 'If a save fails, nothing you typed is lost: the message says what to fix and the cursor goes to that field.'] },
  { id: 'issues', title: 'Client issues', body: ['Log a complaint or concern against a booking. An open issue turns orange after 7 days.', 'Mark it resolved with the tick, or reopen it if it comes back.'] },
  { id: 'bulletin', title: 'Bulletin', body: ['Dates to book early, avoid or that are blacked out on each route, so sales and operations see the same calendar.'] },
  { id: 'tasks', title: 'Tasks', body: ['Jobs one person gives another, with a priority and a due date. My tasks shows what is assigned to you; overdue tasks show in orange, like anything else that needs action now.'] },
  { id: 'admin', title: 'Admin', body: ['Users and roles: add a person before they first sign in with their rawtravel.com Google account.', 'Reassign moves many bookings from one person to another. Settings holds lead times and the add-on list. Backups run every night.'] },
]

/** Help: what each page is for, the words the app uses, keyboard shortcuts and how times are shown. */
export default function Help() {
  return (
    <div className="grid gap-5 max-w-3xl">
      <h1 className="text-xl font-semibold">Help</h1>
      <nav aria-label="On this page" className="flex flex-wrap gap-1">
        {[...SECTIONS.map((s) => [s.id, s.title]), ['glossary', 'Words we use'], ['shortcuts', 'Keyboard shortcuts'], ['times', 'Times and time zones']].map(([id, t]) => <a key={id} href={`#${id}`} className="chip hover:text-ink">{t}</a>)}
      </nav>
      {SECTIONS.map((s) => (
        <section key={s.id} id={s.id} className="card p-5 scroll-mt-6">
          <h2 className="font-semibold">{s.title}</h2>
          <ul className="mt-2 grid gap-1.5 list-disc pl-5 max-w-[68ch]">{s.body.map((t) => <li key={t}>{t}</li>)}</ul>
        </section>
      ))}
      <section id="glossary" className="card p-5 scroll-mt-6">
        <h2 className="font-semibold">Words we use</h2>
        <dl className="mt-3 grid gap-3 max-w-[68ch]">{GLOSSARY.map(([k, v]) => <div key={k}><dt className="font-medium">{k}</dt><dd className="text-muted">{v}</dd></div>)}</dl>
      </section>
      <section id="shortcuts" className="card p-5 scroll-mt-6">
        <h2 className="font-semibold">Keyboard shortcuts</h2>
        <p className="mt-2 text-muted">Press <kbd className="chip !text-ink font-mono">?</kbd> on any page to see them. <kbd className="chip !text-ink font-mono">/</kbd> searches the list, <kbd className="chip !text-ink font-mono">N</kbd> starts a new booking or issue, and <kbd className="chip !text-ink font-mono">G</kbd> then <kbd className="chip !text-ink font-mono">B</kbd> goes to Bookings.</p>
      </section>
      <section id="times" className="card p-5 scroll-mt-6">
        <h2 className="font-semibold">Times and time zones</h2>
        <p className="mt-2 text-muted max-w-[68ch]">Trip dates are calendar dates and mean the same everywhere. Times (when something was saved or arrived) are shown in Sydney time and labelled “Sydney”; point at one to see the Manila time too. New client issues default to today’s date in Manila.</p>
      </section>
    </div>
  )
}
