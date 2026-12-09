import { DESTINATIONS, isDestination, type DestinationId } from './destination'
import { daysBetween, tripDays } from './dates'
import type { Booking } from './types'

export type MapView = 'won' | 'onroute'
export type RegionCount = { id: DestinationId; name: string; clients: number; bookings: number }

/** The map's view and region from the URL; anything unknown falls back to All WON, no region. */
export const parseMapParams = (map?: string, region?: string): { view: MapView; region: DestinationId | null } => ({
  view: map === 'onroute' ? 'onroute' : 'won',
  region: isDestination(region) ? region : null,
})

/** People on a booking: the pax count, else the travellers listed, else one. */
export const clientsOf = (b: Pick<Booking, 'pax_count' | 'travellers'>) => b.pax_count || b.travellers.length || 1

const hasEnd = (b: Booking) => tripDays(b.trip_start_date, b.trip_end_date) !== null
const wonHere = (b: Booking) => b.status === 'won' && isDestination(b.destination)

/** WON trips in a known destination for the view, by start date. All WON drops finished trips; a trip with no usable end stays until its start passes. */
export const mapBookings = (bookings: Booking[], view: MapView, today: string): Booking[] =>
  bookings
    .filter((b) => {
      if (!wonHere(b)) return false
      if (view === 'onroute') return hasEnd(b) && b.trip_start_date <= today && today <= b.trip_end_date!
      return hasEnd(b) ? b.trip_end_date! >= today : b.trip_start_date >= today
    })
    .sort((a, b) => a.trip_start_date.localeCompare(b.trip_start_date))

/** Clients and bookings per region: always all regions, in destination order. */
export const regionCounts = (rows: Booking[]): RegionCount[] =>
  DESTINATIONS.map((d) => {
    const here = rows.filter((b) => b.destination === d.id)
    return { id: d.id, name: d.name, clients: here.reduce((n, b) => n + clientsOf(b), 0), bookings: here.length }
  })

/** Started WON trips from the last 60 days that have no usable end date. */
export const missingEndCount = (bookings: Booking[], today: string) =>
  bookings.filter((b) => wonHere(b) && b.trip_start_date <= today && daysBetween(b.trip_start_date, today) <= 60 && !hasEnd(b)).length

/** Which day of the trip it is today; null without a usable end. */
export const tripDay = (b: Booking, today: string): { day: number; of: number } | null => {
  const of = tripDays(b.trip_start_date, b.trip_end_date)
  return of === null ? null : { day: daysBetween(b.trip_start_date, today) + 1, of }
}
