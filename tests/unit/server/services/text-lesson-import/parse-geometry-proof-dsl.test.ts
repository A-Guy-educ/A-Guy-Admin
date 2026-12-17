import { describe, expect, it } from 'vitest'
import { GeometrySpecV1Schema, type GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'
import type { GeometryProofFact } from '@/infra/contracts/graphics/geometry-proof.v1'
import {
  PROOF_KINDS,
  PROOF_KIND_SPECS,
  buildProofFact,
  emptyProofFact,
  proofFactBoxes,
  proofSlotBoxes,
  proofSlotSize,
} from '@/infra/utils/graphics/geometry-proof-kinds'
import { geometrySpecToDsl } from '@/server/services/lesson-export/geometry-spec-to-dsl'
import { parseGeometryDsl } from '@/server/services/text-lesson-import/parse-geometry-dsl'

const POINTS = `--- נקודות ---
* נקודה A | מיקום: X=0, Y=0
* נקודה B | מיקום: X=4, Y=0
* נקודה C | מיקום: X=4, Y=3
* נקודה D | מיקום: X=0, Y=3
* נקודה M | מיקום: X=4, Y=1.5`

describe('parseGeometryDsl — proof', () => {
  it('reads givens, goals and the starting mode', () => {
    const { spec, warnings } = parseGeometryDsl(`${POINTS}
--- הוכחה: נתון ---
* ישרים מקבילים | AB | CD
* אמצע קטע | M | BC
--- הוכחה: צריך להוכיח ---
* קטעים שווים | AM | MD
* סכום זוויות | AMB | BMD | 180°
* מצב: קל`)
    expect(warnings).toEqual([])
    expect(spec.proof).toEqual({
      givens: [
        { kind: 'parallel', a: ['A', 'B'], b: ['C', 'D'] },
        { kind: 'midpoint', m: 'M', a: 'B', b: 'C' },
      ],
      goals: [
        { kind: 'segment_eq', a: ['A', 'M'], b: ['M', 'D'] },
        {
          kind: 'angle_sum',
          angles: [
            ['A', 'M', 'B'],
            ['B', 'M', 'D'],
          ],
          degrees: 180,
        },
      ],
      mode: 'easy',
    })
    expect(GeometrySpecV1Schema.safeParse(spec).success).toBe(true)
  })

  it('skips rows that name a missing point or have the wrong letters, with a warning', () => {
    const { spec, warnings } = parseGeometryDsl(`${POINTS}
--- הוכחה: צריך להוכיח ---
* קטעים שווים | AB | CZ
* קטעים שווים | ABC | CD
* גודל זווית | ABC
* עיגול | AB
* קטעים שווים | AB | CD`)
    expect(spec.proof).toEqual({ goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }] })
    expect(warnings).toHaveLength(4)
    expect(warnings[0]).toContain('point Z is not in the drawing')
  })

  it('imports the drawing without a proof when no goal survives', () => {
    const { spec, warnings, hasContent } = parseGeometryDsl(`${POINTS}
--- הוכחה: נתון ---
* מקבילית | ABCD`)
    expect(hasContent).toBe(true)
    expect(spec).not.toHaveProperty('proof')
    expect(warnings).toContain('Proof has no goal; the drawing is imported without it')
  })

  it('does not read the proof headers as other groups', () => {
    const { spec } = parseGeometryDsl(`${POINTS}
--- הוכחה: צריך להוכיח ---
* קטע | AB`)
    expect(spec.elements.lines).toEqual([])
    expect(spec.proof?.goals).toEqual([{ kind: 'segment_exists', s: ['A', 'B'] }])
  })
})

describe('geometry DSL round trip — every proof fact kind', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']

  function filled(kind: (typeof PROOF_KINDS)[number]): GeometryProofFact {
    const empty = proofFactBoxes(emptyProofFact(kind))
    let next = 0
    const boxes = proofSlotBoxes(kind, empty.length).flatMap(({ slot, count }) =>
      Array.from({ length: count }, () =>
        Array.from({ length: proofSlotSize(slot) ?? 3 }, () => names[next++]),
      ),
    )
    return buildProofFact(kind, boxes, PROOF_KIND_SPECS[kind].degrees ? 72.5 : undefined)
  }

  it.each(PROOF_KINDS)('%s', (kind) => {
    const spec: GeometrySpecV1 = {
      kind: 'euclidean',
      canvas: { width: 400, height: 300 },
      elements: {
        points: names.map((name, i) => ({ name, x: i, y: i % 3 })),
        lines: [],
        circles: [],
        angles: [],
      },
      proof: { givens: [filled(kind)], goals: [filled(kind)], mode: 'hard' },
    }
    const { spec: back, warnings } = parseGeometryDsl(geometrySpecToDsl(spec))
    expect(warnings).toEqual([])
    expect(back.proof).toEqual(spec.proof)
  })
})
