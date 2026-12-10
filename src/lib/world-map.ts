import type { DestinationId } from './destination'

/** Where each destination's pin sits on the globe: longitude, latitude. */
export const POINTS: Record<DestinationId, [number, number]> = {
  camino: [-6.5, 42.6], uk: [-2, 54], alps: [9, 46.5], it: [12.5, 42.3], au: [134, -25], nz: [172, -41.5], jp: [137, 36.5],
}
export const SHORT: Record<DestinationId, string> = { camino: 'Camino', uk: 'UK', au: 'Australia', nz: 'NZ', alps: 'ALPS', it: 'Italy', jp: 'Japan' }
/** One fixed colour per destination, so it never changes with the counts. */
export const destinationColour = (id: DestinationId) => `var(--d-${id})`
