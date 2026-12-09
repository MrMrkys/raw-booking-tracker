import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export const DESTINATIONS = [
  { id: 'camino', name: 'Camino Route', allRoutes: 'All Camino routes' },
  { id: 'uk', name: 'United Kingdom', allRoutes: 'All United Kingdom routes' },
  { id: 'au', name: 'Australia', allRoutes: 'All Australia routes' },
  { id: 'nz', name: 'New Zealand', allRoutes: 'All New Zealand routes' },
  { id: 'alps', name: 'ALPS', allRoutes: 'All ALPS routes' },
  { id: 'it', name: 'Italy', allRoutes: 'All Italy routes' },
  { id: 'jp', name: 'Japan', allRoutes: 'All Japan routes' },
] as const
export type DestinationId = (typeof DESTINATIONS)[number]['id']
export const isDestination = (v: unknown): v is DestinationId => DESTINATIONS.some((d) => d.id === v)
export const destinationName = (id: DestinationId) => DESTINATIONS.find((d) => d.id === id)!.name
/** A stored destination id as people read it; anything unknown is shown as stored. */
export const destinationLabel = (v: string) => (isDestination(v) ? destinationName(v) : v)
/** A list's read-only `dest` param: 'all', a destination id, or null to use the chosen-destination cookie. */
export const parseListDest = (v: string | undefined): DestinationId | 'all' | null => (v === 'all' ? 'all' : isDestination(v) ? v : null)
/** The bulletin's default Route value: every route of this destination. */
export const allRoutesLabel = (id: DestinationId) => DESTINATIONS.find((d) => d.id === id)!.allRoutes
/** The destination chosen in this browser session, or null before they have picked one. */
export async function getChosenDestination(): Promise<DestinationId | null> {
  const v = (await cookies()).get('dest')?.value
  return isDestination(v) ? v : null
}
/** Pages for one destination call this: with no choice yet they send the person to the destination picker first. */
export async function requireDestination(path: string): Promise<DestinationId> {
  const d = await getChosenDestination()
  if (!d) redirect(`/destinations?back=${encodeURIComponent(path)}`)
  return d
}
/** Used when saving: the chosen destination (Camino Route if somehow none). */
export async function getDestination(): Promise<DestinationId> {
  const v = (await cookies()).get('dest')?.value
  return isDestination(v) ? v : 'camino'
}
/** Only same-site paths are allowed as a return address. */
export const safeBack = (v: string | null) => (v && /^\/(?!\/)[^\\\s]*$/.test(v) ? v : '/bookings')
