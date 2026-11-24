import { cookies } from 'next/headers'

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
/** The destination the person last chose (remembered in a cookie); Camino Route until they choose. */
export async function getDestination(): Promise<DestinationId> {
  const v = (await cookies()).get('dest')?.value
  return isDestination(v) ? v : 'camino'
}
/** Only same-site paths are allowed as a return address. */
export const safeBack = (v: string | null) => (v && /^\/(?!\/)[^\\\s]*$/.test(v) ? v : '/bookings')
