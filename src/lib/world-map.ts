import type { DestinationId } from './destination'

export type Continent = 'oceania' | 'asia' | 'europe'
export const CONTINENTS: { id: Continent; name: string }[] = [{ id: 'oceania', name: 'Oceania' }, { id: 'asia', name: 'Asia' }, { id: 'europe', name: 'Europe' }]
export const CONTINENT_OF: Record<DestinationId, Continent> = { camino: 'europe', uk: 'europe', alps: 'europe', it: 'europe', au: 'oceania', nz: 'oceania', jp: 'asia' }

/** Each destination's dot on the globe (longitude, latitude), and where its label starts from there, so the label sits off the land. */
export const POINTS: Record<DestinationId, [number, number]> = {
  camino: [-6.5, 42.6], uk: [-2, 54], alps: [9, 46.5], it: [12.5, 42.3], au: [134, -25], nz: [172, -41.5], jp: [137, 36.5],
}
export const LABEL_AT: Record<DestinationId, [number, number]> = {
  camino: [-26, 6], uk: [-34, -6], alps: [28, -30], it: [34, 22], au: [0, 62], nz: [26, 12], jp: [34, 8],
}
export const SHORT: Record<DestinationId, string> = { camino: 'Camino', uk: 'UK', au: 'Australia', nz: 'NZ', alps: 'ALPS', it: 'Italy', jp: 'Japan' }
export const continentColour = (c: Continent) => `var(--cont-${c})`
export const destinationColour = (id: DestinationId) => continentColour(CONTINENT_OF[id])
