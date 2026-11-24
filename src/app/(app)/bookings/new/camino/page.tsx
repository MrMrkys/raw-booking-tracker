import { BookingSection, Field, RequestsSection } from '@/components/BookingFields'
import { TabPanel, Tabs } from '@/components/Tabs'
import { TravellersEditor } from '@/components/TravellersEditor'
import { fetchRefs } from '@/lib/data'
import { requirePerm } from '@/lib/session'
import { createBooking } from '../../actions'

export default async function NewBooking({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const { sb, me, perms } = await requirePerm('bookings.write')
  const { routes, users } = await fetchRefs(sb)
  return (
    <div className="max-w-5xl">
      <p className="text-sm text-muted"><a href="/bookings" className="underline">Bookings</a> / New booking / Camino Route</p>
      <h1 className="text-xl font-semibold mt-1">New Camino booking</h1>
      {error && <p role="alert" className="chip chip-bad mt-3 !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      <form action={createBooking} className="mt-4">
        <Tabs tabs={[{ id: 'travellers', label: 'Travellers' }, { id: 'booking', label: 'Booking details' }, { id: 'requests', label: 'Special requests' }, { id: 'notes', label: 'Notes' }]}>
          <TabPanel id="travellers"><TravellersEditor /></TabPanel>
          <TabPanel id="booking"><BookingSection routes={routes} users={users} meId={me.id} canOverride={perms.has('admin.override_dates')} /></TabPanel>
          <TabPanel id="requests"><RequestsSection /></TabPanel>
          <TabPanel id="notes">
            <Field label="Opening note (optional). Once the booking is saved, a note cannot be edited or removed." name="first_note" wide>
              <textarea id="first_note" name="first_note" rows={5} maxLength={5000} className="input" />
            </Field>
          </TabPanel>
        </Tabs>
        <div className="mt-4 flex items-center gap-3">
          <button className="btn btn-primary">Create booking</button>
          <span className="text-xs text-muted">All four sections are saved together.</span>
        </div>
      </form>
    </div>
  )
}
