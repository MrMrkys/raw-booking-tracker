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

export type View = { lon: number; lat: number; k: number }
/** The map's view of each destination on its own: its countries fill the frame (Norway makes ALPS a wide one). */
export const FOCUS: Record<DestinationId, View> = {
  camino: { lon: -2, lat: 43.5, k: 5.5 }, uk: { lon: -3, lat: 55.3, k: 8.5 }, alps: { lon: 12, lat: 56.5, k: 3.2 }, it: { lon: 12.5, lat: 42, k: 8.5 },
  au: { lon: 133.5, lat: -27.5, k: 2.9 }, nz: { lon: 173, lat: -41, k: 7.5 }, jp: { lon: 137.5, lat: 38, k: 6.5 },
}
/** Where a label goes when its destination is framed on its own: LABEL_AT would cover its land at this size. */
export const FOCUS_LABEL_AT: Partial<Record<DestinationId, [number, number]>> = { uk: [44, -8], alps: [-24, -42], it: [-40, 16], nz: [-30, -22], jp: [-28, -30] }
/** The countries coloured for each destination (keys of world-countries.json). */
export const COUNTRIES_OF: Record<DestinationId, readonly string[]> = {
  camino: ['es', 'pt', 'fr'], uk: ['gb'], alps: ['fr', 'ch', 'at', 'si', 'no'], it: ['it'], au: ['au'], nz: ['nz'], jp: ['jp'],
}
