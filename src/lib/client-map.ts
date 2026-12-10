import { DESTINATIONS, isDestination, type DestinationId } from './destination'
import { daysBetween, tripDays } from './dates'
import { leadName } from './format'
import type { Booking } from './types'

export type MapView = 'won' | 'onroute'
export type RegionCount = { id: DestinationId; name: string; clients: number; bookings: number }

/** A booking as the map's lists show it. Nothing else about the booking is sent to the browser. */
export type ClientRow = { id: string; destination: DestinationId; name: string; route: string; start: string; end: string | null; clients: number }

/** The map's view from the URL; anything unknown falls back to All Clients. */
export const parseMapView = (map?: string): MapView => (map === 'onroute' ? 'onroute' : 'won')

/** People on a booking: the pax count, else the travellers listed, else one. */
export const clientsOf = (b: Pick<Booking, 'pax_count' | 'travellers'>) => b.pax_count || b.travellers.length || 1

const hasEnd = (b: Booking) => tripDays(b.trip_start_date, b.trip_end_date) !== null
const wonHere = (b: Booking) => b.status === 'won' && isDestination(b.destination)

/** WON trips in a known destination for the view, by start date. All Clients drops finished trips (one with no usable end stays until its start passes); On route this month is every trip starting in today's month. */
export const mapBookings = (bookings: Booking[], view: MapView, today: string): Booking[] =>
  bookings
    .filter((b) => {
      if (!wonHere(b)) return false
      if (view === 'onroute') return b.trip_start_date.slice(0, 7) === today.slice(0, 7)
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

export const toClientRow = (b: Booking, route: string): ClientRow =>
  ({ id: b.id, destination: b.destination as DestinationId, name: leadName(b), route, start: b.trip_start_date, end: b.trip_end_date, clients: clientsOf(b) })
