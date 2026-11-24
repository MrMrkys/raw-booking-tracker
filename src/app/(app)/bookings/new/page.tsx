import { RegionCards } from '@/components/RegionCards'
import { requirePerm } from '@/lib/session'

export default async function NewBookingRegion() {
  await requirePerm('bookings.write')
  return (
    <div className="max-w-5xl">
      <h1 className="text-xl font-semibold">New booking</h1>
      <p className="text-muted mt-1 mb-5">Choose the region this booking is for.</p>
      <RegionCards />
    </div>
  )
}
