import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export const DESTINATIONS = [
  { id: 'camino', name: 'Camino Route', live: true },
  { id: 'uk', name: 'United Kingdom', live: false },
  { id: 'au', name: 'Australia', live: false },
  { id: 'nz', name: 'New Zealand', live: false },
  { id: 'alps', name: 'ALPS', live: false },
] as const
export type DestinationId = (typeof DESTINATIONS)[number]['id']
export const isDestination = (v: unknown): v is DestinationId => DESTINATIONS.some((d) => d.id === v)
export const destinationName = (id: DestinationId) => DESTINATIONS.find((d) => d.id === id)!.name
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
