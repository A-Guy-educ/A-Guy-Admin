import { describe, expect, it } from 'vitest'
import { GeometrySpecV1Schema, type GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'

const drawing = (proof: unknown): unknown => ({
  kind: 'euclidean',
  canvas: { width: 400, height: 300 },
  elements: {
    points: [
      { name: 'A', x: 0, y: 0 },
      { name: 'B', x: 10, y: 0 },
      { name: 'C', x: 10, y: 10 },
      { name: 'D', x: 0, y: 10 },
      { name: 'M', x: 10, y: 5 },
    ],
    lines: [],
    circles: [],
    angles: [],
  },
  proof,
})

const parse = (proof: unknown) => GeometrySpecV1Schema.safeParse(drawing(proof))

describe('GeometrySpecV1.proof', () => {
  it('is optional', () => {
    const { proof: _, ...plain } = drawing(undefined) as GeometrySpecV1
    expect(GeometrySpecV1Schema.safeParse(plain).success).toBe(true)
  })

  it('accepts givens, goals and a starting mode', () => {
    const result = parse({
      givens: [
        { kind: 'parallel', a: ['A', 'B'], b: ['C', 'D'] },
        { kind: 'midpoint', m: 'M', a: 'B', b: 'C' },
      ],
      goals: [{ kind: 'segment_eq', a: ['A', 'M'], b: ['M', 'D'] }],
      mode: 'hard',
    })
    expect(result.success).toBe(true)
    expect(result.data?.proof?.givens).toHaveLength(2)
  })

  it('accepts goals with no givens and no mode', () => {
    expect(
      parse({ goals: [{ kind: 'angle_measure', angle: ['A', 'B', 'C'], degrees: 90 }] }).success,
    ).toBe(true)
  })

  it('needs at least one goal', () => {
    expect(parse({ goals: [] }).success).toBe(false)
    expect(parse({ givens: [{ kind: 'parallelogram', q: ['A', 'B', 'C', 'D'] }] }).success).toBe(
      false,
    )
  })

  it('rejects a point that is not in the drawing', () => {
    const result = parse({ goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'X'] }] })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe(
      'Proof names point "X", which is not in the drawing',
    )
  })

  it('checks the points of givens too', () => {
    const result = parse({
      givens: [{ kind: 'midpoint', m: 'Z', a: 'B', b: 'C' }],
      goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }],
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toContain('"Z"')
  })

  it('rejects an unknown fact kind', () => {
    expect(parse({ goals: [{ kind: 'circle_tangent', a: ['A', 'B'] }] }).success).toBe(false)
  })

  it('rejects stray fields on a fact and on the proof', () => {
    expect(
      parse({ goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'], note: 'x' }] }).success,
    ).toBe(false)
    expect(
      parse({ goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }], title: 'x' }).success,
    ).toBe(false)
  })

  it('rejects an unknown mode', () => {
    const goals = [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }]
    expect(parse({ goals, mode: 'medium' }).success).toBe(false)
  })

  it('checks the points of every fact shape, angle sums included', () => {
    const goal = {
      kind: 'angle_sum',
      angles: [
        ['A', 'B', 'C'],
        ['C', 'B', 'Z'],
      ],
      degrees: 180,
    }
    expect(parse({ goals: [goal] }).success).toBe(false)
  })
})
