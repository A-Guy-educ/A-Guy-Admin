import { describe, expect, it } from 'vitest'
import {
  GeometryProofFactSchema,
  type GeometryProofFact,
} from '@/infra/contracts/graphics/geometry-proof.v1'
import {
  PROOF_KINDS,
  PROOF_KIND_SPECS,
  buildProofFact,
  changeProofFactKind,
  emptyProofFact,
  formatProofFact,
  parseProofLetters,
  proofFactBoxes,
  proofKindByLabel,
  proofSlotBoxes,
  proofSlotSize,
  type GeometryProofKind,
} from '@/infra/utils/graphics/geometry-proof-kinds'

const contractKinds = GeometryProofFactSchema.options.map(
  (option) => option.shape.kind.value as GeometryProofKind,
)

/** Every box of an empty row filled with distinct letters, plus 40° where needed. */
function filledFact(kind: GeometryProofKind): GeometryProofFact {
  const letters = 'ABCDEFGHIJKL'.split('')
  const empty = proofFactBoxes(emptyProofFact(kind))
  const slots = proofSlotBoxes(kind, empty.length)
  let next = 0
  const boxes = slots.flatMap(({ slot, count }) =>
    Array.from({ length: count }, () =>
      Array.from({ length: proofSlotSize(slot) ?? 3 }, () => letters[next++]),
    ),
  )
  return buildProofFact(kind, boxes, PROOF_KIND_SPECS[kind].degrees ? 40 : undefined)
}

describe('geometry proof kinds', () => {
  it('covers exactly the contract fact kinds, each with its own Hebrew name', () => {
    expect([...PROOF_KINDS].sort()).toEqual([...contractKinds].sort())
    const labels = PROOF_KINDS.map((kind) => PROOF_KIND_SPECS[kind].label)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it.each(contractKinds)('fills a %s row into a fact the contract accepts', (kind) => {
    const fact = filledFact(kind)
    expect(GeometryProofFactSchema.safeParse(fact).success).toBe(true)
    expect(buildProofFact(kind, proofFactBoxes(fact), 'degrees' in fact ? 40 : undefined)).toEqual(
      fact,
    )
  })

  it('finds a kind by its Hebrew name', () => {
    expect(proofKindByLabel('משולשים חופפים')).toBe('triangle_congruent')
    expect(proofKindByLabel(' מקבילית ')).toBe('parallelogram')
    expect(proofKindByLabel('עיגול')).toBeUndefined()
  })

  it('pads a half-typed row with empty letters, which the contract rejects', () => {
    const fact = buildProofFact('segment_eq', [['A']])
    expect(fact).toEqual({ kind: 'segment_eq', a: ['A', ''], b: ['', ''] })
    expect(GeometryProofFactSchema.safeParse(fact).success).toBe(false)
  })

  it('keeps an angle sum at two angles or more', () => {
    expect(emptyProofFact('angle_sum')).toEqual({
      kind: 'angle_sum',
      angles: [
        ['', '', ''],
        ['', '', ''],
      ],
    })
    const three = buildProofFact(
      'angle_sum',
      [
        ['A', 'B', 'C'],
        ['C', 'B', 'D'],
        ['D', 'B', 'E'],
      ],
      180,
    )
    expect(three).toMatchObject({ angles: { length: 3 }, degrees: 180 })
  })

  it('keeps letters box by box when the kind changes', () => {
    const fact: GeometryProofFact = { kind: 'angle_eq', a: ['A', 'B', 'C'], b: ['D', 'E', 'F'] }
    expect(changeProofFactKind(fact, 'triangle_congruent')).toEqual({
      kind: 'triangle_congruent',
      t1: ['A', 'B', 'C'],
      t2: ['D', 'E', 'F'],
    })
    expect(changeProofFactKind(fact, 'segment_eq')).toEqual({
      kind: 'segment_eq',
      a: ['A', 'B'],
      b: ['D', 'E'],
    })
    const measure = changeProofFactKind(
      { kind: 'angle_measure', angle: ['A', 'B', 'C'], degrees: 30 },
      'angle_sum',
    )
    expect(measure).toEqual({
      kind: 'angle_sum',
      angles: [
        ['A', 'B', 'C'],
        ['', '', ''],
      ],
      degrees: 30,
    })
  })

  describe('parseProofLetters', () => {
    const names = ['A', 'A1', 'B', "C'"]

    it('reads the drawing names longest first', () => {
      expect(parseProofLetters('A1B', names)).toEqual(['A1', 'B'])
      expect(parseProofLetters("BC'", names)).toEqual(['B', "C'"])
    })

    it('matches names in any case', () => {
      expect(parseProofLetters('ab', names)).toEqual(['A', 'B'])
    })

    it('reads unknown letters one by one and skips spaces, commas and signs', () => {
      expect(parseProofLetters('∠ A, X b', names)).toEqual(['A', 'X', 'B'])
    })
  })

  it('formats facts as one line', () => {
    expect(formatProofFact({ kind: 'segment_eq', a: ['A', 'M'], b: ['M', 'D'] })).toBe('AM = MD')
    expect(formatProofFact({ kind: 'angle_measure', angle: ['A', 'B', 'C'], degrees: 40 })).toBe(
      '∠ABC = 40°',
    )
    expect(
      formatProofFact({
        kind: 'angle_sum',
        angles: [
          ['A', 'B', 'C'],
          ['C', 'B', 'D'],
        ],
        degrees: 180,
      }),
    ).toBe('∠ABC + ∠CBD = 180°')
    expect(
      formatProofFact({ kind: 'triangle_congruent', t1: ['A', 'B', 'C'], t2: ['D', 'E', 'F'] }),
    ).toBe('△ABC ≅ △DEF')
    expect(formatProofFact({ kind: 'midpoint', m: 'M', a: 'B', b: 'C' })).toBe('M אמצע הקטע BC')
    expect(formatProofFact({ kind: 'parallelogram', q: ['A', 'B', 'C', 'D'] })).toBe('מקבילית ABCD')
  })
})
