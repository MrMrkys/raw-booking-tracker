import { geoOrthographic, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { DESTINATIONS } from '@/lib/destination'
import countries from '@/lib/world-countries.json'
import { COUNTRIES_OF, FOCUS, POINTS } from '@/lib/world-map'

// The globe's drawing: 640 by 440, radius 205.
describe('map focus', () => {
  for (const { id } of DESTINATIONS) it(`${id} fits the frame and fills a good part of it`, () => {
    const { lon, lat, k } = FOCUS[id]
    const projection = geoOrthographic().translate([320, 220]).scale(205 * k).rotate([-lon, -lat]).clipAngle(90)
    const [x, y] = projection(POINTS[id])!
    expect(x > 0 && x < 640 && y > 0 && y < 440).toBe(true)
    // Each country's largest piece; far islands may fall outside.
    const main = COUNTRIES_OF[id].map((c) => [...(countries as unknown as Record<string, { coordinates: number[][][][] }>)[c].coordinates].sort((a, b) => b[0].length - a[0].length)[0])
    const [[x0, y0], [x1, y1]] = geoPath(projection).bounds({ type: 'MultiPolygon', coordinates: main } as GeoPermissibleObjects)
    expect([x0 >= 0, y0 >= 0, x1 <= 640, y1 <= 440]).toEqual([true, true, true, true])
    expect(Math.max((x1 - x0) / 640, (y1 - y0) / 440)).toBeGreaterThan(0.35)
  })
})
