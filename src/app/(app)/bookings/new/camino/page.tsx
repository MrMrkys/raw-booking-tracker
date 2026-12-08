import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { BookingSection, Field, RequestsSection } from '@/components/BookingFields'
import { BookingForm } from '@/components/BookingForm'
import { TabPanel, Tabs } from '@/components/Tabs'
import { TravellersEditor } from '@/components/TravellersEditor'
import { fetchRefs } from '@/lib/data'
import { destinationName, requireDestination } from '@/lib/destination'
import { requirePerm } from '@/lib/session'
import { createBooking } from '../../actions'

export default async function NewBooking() {
  const { sb, me, perms } = await requirePerm('bookings.write')
  const dest = await requireDestination('/bookings/new/camino')
  const { routes: allRoutes, users } = await fetchRefs(sb)
  const routes = allRoutes.filter((r) => r.destination === dest)
  return (
    <div className="max-w-5xl">
      <Link href="/bookings" className="btn !min-h-9 mb-3 inline-flex items-center gap-1"><ChevronLeft size={16} aria-hidden />Back to bookings</Link>
      <h1 className="text-xl font-semibold mt-1">New {destinationName(dest).replace(/ Route$/, '')} booking</h1>
      <BookingForm action={createBooking} canOverride={perms.has('admin.override_dates')} className="mt-4">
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
      </BookingForm>
    </div>
  )
}
