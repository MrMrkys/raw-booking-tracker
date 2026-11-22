import { BookingFields, Field } from '@/components/BookingFields'
import { fetchRefs } from '@/lib/data'
import { requirePerm } from '@/lib/session'
import { createBooking } from '../actions'

export default async function NewBooking({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  const { sb, me, perms } = await requirePerm('bookings.write')
  const { routes, users } = await fetchRefs(sb)
  return (
    <div className="max-w-4xl">
      <h1 className="text-xl font-semibold">New booking</h1>
      {error && <p role="alert" className="chip chip-bad mt-3 !rounded-md !px-3 !py-2 !text-sm">{error}</p>}
      <form action={createBooking} className="card mt-4 p-4 grid gap-6">
        <div>
          <h2 className="font-semibold mb-3">Lead traveller</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <Field label="First name" name="first_name"><input id="first_name" name="first_name" required className="input" /></Field>
            <Field label="Surname" name="surname"><input id="surname" name="surname" required className="input" /></Field>
            <Field label="Room" name="room_type">
              <select id="room_type" name="room_type" className="input"><option value="">Not set</option><option value="single">Single</option><option value="double_twin">Double or twin</option></select>
            </Field>
            <Field label="Dietary and medical" name="dietary_medical" wide><input id="dietary_medical" name="dietary_medical" className="input" /></Field>
            <Field label="Height for bike trips" name="bike_height"><input id="bike_height" name="bike_height" className="input" /></Field>
          </div>
          <p className="text-xs text-muted mt-2">Add more travellers on the booking page after saving.</p>
        </div>
        <div>
          <h2 className="font-semibold mb-3">Booking</h2>
          <BookingFields routes={routes} users={users} meId={me.id} canOverride={perms.has('admin.override_dates')} />
        </div>
        <div><button className="btn btn-primary">Create booking</button></div>
      </form>
    </div>
  )
}
