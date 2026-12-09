import { describe, expect, it } from 'vitest'
import type { GeometrySpecV1 } from '@/infra/contracts'
import {
  findGeometryRefs,
  geometryRefLabel,
  geometryScene,
  pickGeometryRef,
  sameGeometryRef,
  type GeometryRef,
} from '@/infra/utils/graphics/geometry-refs'

// Isosceles ABC with the altitude AD; D is on BC.
const spec: GeometrySpecV1 = {
  kind: 'euclidean',
  canvas: { width: 400, height: 300 },
  elements: {
    points: [
      { name: 'A', x: 0, y: 4 },
      { name: 'B', x: -3, y: 0 },
      { name: 'C', x: 3, y: 0 },
      { name: 'D', x: 0, y: 0 },
      { name: "A'", x: 5, y: 4 },
    ],
    lines: [
      { from: 'A', to: 'D', style: 'solid' },
      { from: 'A', to: 'B', style: 'solid' },
    ],
    circles: [],
    angles: [],
    triangles: [{ points: ['A', 'B', 'C'] }],
  },
}
const scene = geometryScene(spec)

const segment = (a: string, b: string): GeometryRef => ({ kind: 'segment', points: [a, b] })
const angle = (a: string, v: string, b: string): GeometryRef => ({
  kind: 'angle',
  points: [a, v, b],
})
const polygon = (...points: string[]): GeometryRef => ({ kind: 'polygon', points })
const labels = (text: string) => findGeometryRefs(text, scene).map(geometryRefLabel)

describe('the drawing', () => {
  it('collects lines and triangle sides once each, and the triangles', () => {
    expect(scene.segments).toEqual([
      ['A', 'D'],
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'A'],
    ])
    expect(scene.polygons).toEqual([['A', 'B', 'C']])
  })
})

describe('names in proof text', () => {
  it('finds segments, angles and triangles as authors write them', () => {
    expect(labels('$AB = AC$')).toEqual(['AB', 'AC'])
    expect(labels(String.raw`$\angle BAD = \angle CAD$`)).toEqual(['∠BAD', '∠CAD'])
    expect(labels(String.raw`$\triangle ABD \cong \triangle ACD$`)).toEqual(['△ABD', '△ACD'])
    expect(labels('∢ABD, ∠ACB, △ABC, ΔABD, <BAD')).toEqual(['∠ABD', '∠ACB', '△ABC', '△ABD', '∠BAD'])
    expect(labels(String.raw`$AD \perp BC$`)).toEqual(['AD', 'BC'])
    expect(labels("$A'B$")).toEqual(["A'B"])
  })

  it('reads ∠B as the angle at B when two drawn rays leave it', () => {
    expect(findGeometryRefs('∢B = ∢C', scene)).toEqual([angle('A', 'B', 'C'), angle('B', 'C', 'A')])
    // Three rays leave A and D: ∠A and ∠D name no single angle.
    expect(labels('∢A, ∢D')).toEqual([])
  })

  it('names a part once, however it is written', () => {
    // D is on BC, so ∠ABD is ∠ABC.
    expect(labels(String.raw`$\angle ABC = \angle ABD = \angle CBA$, $AB = BA$`)).toEqual([
      '∠ABC',
      'AB',
    ])
  })

  it('ignores words, criteria, LaTeX commands and names not in the drawing', () => {
    for (const text of [
      'נתון',
      'Given',
      'לפי צ.ז.צ',
      'SAS',
      String.raw`\Rightarrow`,
      String.raw`\Delta`,
      '$AE = EB$',
      'BDC',
      '$A$',
    ]) {
      expect(labels(text), text).toEqual([])
    }
  })
})

describe('the same part', () => {
  it('matches segments, triangles and angles by what they are', () => {
    expect(sameGeometryRef(segment('A', 'B'), segment('B', 'A'), scene)).toBe(true)
    expect(sameGeometryRef(segment('A', 'B'), segment('A', 'D'), scene)).toBe(false)
    expect(sameGeometryRef(polygon('A', 'B', 'C'), polygon('C', 'A', 'B'), scene)).toBe(true)
    expect(sameGeometryRef(angle('A', 'B', 'D'), angle('C', 'B', 'A'), scene)).toBe(true)
    expect(sameGeometryRef(angle('B', 'A', 'D'), angle('B', 'A', 'C'), scene)).toBe(false)
    expect(sameGeometryRef(segment('A', 'B'), polygon('A', 'B', 'C'), scene)).toBe(false)
  })
})

describe('picking by tap', () => {
  // 50px per unit, y down: A(0,-200) B(-150,0) C(150,0) D(0,0).
  const toScreen = (p: { x: number; y: number }) => ({ x: p.x * 50, y: -p.y * 50 })
  const pick = (x: number, y: number) => pickGeometryRef(scene, { x, y }, toScreen)

  it('picks the segment under the tap', () => {
    expect(pick(-75, -104)).toEqual(segment('A', 'B'))
    expect(pick(60, 6)).toEqual(segment('B', 'C'))
  })

  it('picks the angle a tap near a vertex falls in', () => {
    expect(pick(-120, -15)).toEqual(angle('A', 'B', 'C'))
    // Left of the altitude at D: ∠BDA, not ∠ADC.
    const atD = pick(-20, -15)
    expect(atD && sameGeometryRef(atD, angle('B', 'D', 'A'), scene)).toBe(true)
  })

  it('picks the shape around a tap away from lines and vertices', () => {
    expect(pick(-50, -66)).toEqual(polygon('A', 'B', 'C'))
  })

  it('picks nothing on a point, on the straight side of a vertex, or in empty space', () => {
    expect(pick(0, 3)).toBeNull()
    expect(pick(300, -300)).toBeNull()
  })
})
