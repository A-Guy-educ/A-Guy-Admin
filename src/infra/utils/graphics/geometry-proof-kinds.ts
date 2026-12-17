import type { GeometryProofFact } from '@/infra/contracts/graphics/geometry-proof.v1'

/**
 * How each proof fact kind is written: its Hebrew name and the letter boxes
 * its points are typed in. The block editor, the "הוכחה" preview line and the
 * Hebrew geometry DSL all read facts through this table, so they agree.
 */

export type GeometryProofKind = GeometryProofFact['kind']

/**
 * A letter box and the fact field(s) it fills:
 * - `tuple`: points stored as one array (segment AB → `a: ['A', 'B']`).
 * - `points`: single-point fields typed in one box (the BC of "M is the
 *   midpoint of BC" fills `a` and `b`).
 * - `list`: any number of points, at least `min`.
 * - `tuples`: one box per `size`-point array, at least `min` (an angle sum).
 * `symbol` goes before the letters; `after` is the text between this slot and the next.
 */
export type ProofSlot = (
  | { type: 'tuple'; key: string; size: number }
  | { type: 'points'; keys: readonly string[] }
  | { type: 'list'; key: string; min: number }
  | { type: 'tuples'; key: string; size: number; min: number }
) & { symbol?: '∠' | '△'; after?: string }

export interface ProofKindSpec {
  /** Hebrew name, shown in the kind select and written in the DSL. */
  label: string
  group: 'relation' | 'shape' | 'structure'
  slots: readonly ProofSlot[]
  /** The fact also carries a size in degrees, written after the last box. */
  degrees?: boolean
  /** How to order the letters, when it matters. */
  hint?: string
}

const ANGLE_HINT = 'Angle: end of one ray, vertex, end of the other'
const TRIANGLE_PAIR_HINT = 'Matching vertices in the same order'
const TRAPEZOID_HINT = 'Bases first and last: AB ∥ CD'

const segment = (key: string, after?: string): ProofSlot => ({ type: 'tuple', key, size: 2, after })
const angle = (key: string, after?: string): ProofSlot => ({
  type: 'tuple',
  key,
  size: 3,
  symbol: '∠',
  after,
})
const triangle = (key: string, after?: string): ProofSlot => ({
  type: 'tuple',
  key,
  size: 3,
  symbol: '△',
  after,
})
const quad: ProofSlot = { type: 'tuple', key: 'q', size: 4 }

export const PROOF_KIND_SPECS: Record<GeometryProofKind, ProofKindSpec> = {
  segment_eq: { label: 'קטעים שווים', group: 'relation', slots: [segment('a', '='), segment('b')] },
  angle_eq: {
    label: 'זוויות שוות',
    group: 'relation',
    slots: [angle('a', '='), angle('b')],
    hint: ANGLE_HINT,
  },
  angle_measure: {
    label: 'גודל זווית',
    group: 'relation',
    slots: [angle('angle', '=')],
    degrees: true,
    hint: ANGLE_HINT,
  },
  angle_sum: {
    label: 'סכום זוויות',
    group: 'relation',
    slots: [{ type: 'tuples', key: 'angles', size: 3, min: 2, symbol: '∠', after: '=' }],
    degrees: true,
    hint: ANGLE_HINT,
  },
  triangle_congruent: {
    label: 'משולשים חופפים',
    group: 'relation',
    slots: [triangle('t1', '≅'), triangle('t2')],
    hint: TRIANGLE_PAIR_HINT,
  },
  triangle_similar: {
    label: 'משולשים דומים',
    group: 'relation',
    slots: [triangle('t1', '∼'), triangle('t2')],
    hint: TRIANGLE_PAIR_HINT,
  },
  parallel: { label: 'ישרים מקבילים', group: 'relation', slots: [segment('a', '∥'), segment('b')] },
  perpendicular: {
    label: 'ישרים מאונכים',
    group: 'relation',
    slots: [segment('a', '⊥'), segment('b')],
  },
  midpoint: {
    label: 'אמצע קטע',
    group: 'relation',
    slots: [
      { type: 'points', keys: ['m'], after: 'אמצע הקטע' },
      { type: 'points', keys: ['a', 'b'] },
    ],
  },
  isosceles: {
    label: 'משולש שווה שוקיים',
    group: 'shape',
    slots: [{ type: 'tuple', key: 't', size: 3 }],
    hint: 'Apex first',
  },
  parallelogram: { label: 'מקבילית', group: 'shape', slots: [quad] },
  rectangle: { label: 'מלבן', group: 'shape', slots: [quad] },
  rhombus: { label: 'מעוין', group: 'shape', slots: [quad] },
  square: { label: 'ריבוע', group: 'shape', slots: [quad] },
  trapezoid: { label: 'טרפז', group: 'shape', slots: [quad], hint: TRAPEZOID_HINT },
  trapezoid_isosceles: {
    label: 'טרפז שווה שוקיים',
    group: 'shape',
    slots: [quad],
    hint: TRAPEZOID_HINT,
  },
  segment_exists: { label: 'קטע', group: 'structure', slots: [segment('s')] },
  triangle_exists: {
    label: 'משולש',
    group: 'structure',
    slots: [{ type: 'tuple', key: 't', size: 3 }],
  },
  collinear: {
    label: 'נקודות על ישר אחד',
    group: 'structure',
    slots: [{ type: 'list', key: 'points', min: 3 }],
  },
  between: {
    label: 'נקודה על קטע',
    group: 'structure',
    slots: [
      { type: 'points', keys: ['m'], after: 'על הקטע' },
      { type: 'points', keys: ['a', 'b'] },
    ],
  },
  ray_between: {
    label: 'קרן בין שתי קרניים',
    group: 'structure',
    slots: [
      { type: 'points', keys: ['vertex', 'm'], after: 'בין' },
      { type: 'points', keys: ['a', 'b'] },
    ],
    hint: 'Vertex and a point on the ray, then the ends of the two rays around it',
  },
}

export const PROOF_KINDS = Object.keys(PROOF_KIND_SPECS) as GeometryProofKind[]

/** The kind whose Hebrew name is `label`, if any. */
export function proofKindByLabel(label: string): GeometryProofKind | undefined {
  const wanted = label.trim()
  return PROOF_KINDS.find((kind) => PROOF_KIND_SPECS[kind].label === wanted)
}

/** Letters a box holds; `list` boxes have no fixed count. */
export function proofSlotSize(slot: ProofSlot): number | undefined {
  if (slot.type === 'list') return undefined
  return slot.type === 'points' ? slot.keys.length : slot.size
}

/** Which boxes each slot of `kind` owns, given the row's box count. */
export function proofSlotBoxes(
  kind: GeometryProofKind,
  boxCount: number,
): Array<{ slot: ProofSlot; start: number; count: number }> {
  const { slots } = PROOF_KIND_SPECS[kind]
  const fixed = slots.filter((slot) => slot.type !== 'tuples').length
  let start = 0
  return slots.map((slot) => {
    const count = slot.type === 'tuples' ? Math.max(slot.min, boxCount - fixed) : 1
    const entry = { slot, start, count }
    start += count
    return entry
  })
}

const pointList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : []

const pointName = (value: unknown): string => (typeof value === 'string' ? value : '')

/** A fact's letter boxes, in row order: the point names typed in each. */
export function proofFactBoxes(fact: GeometryProofFact): string[][] {
  const fields = fact as unknown as Record<string, unknown>
  return PROOF_KIND_SPECS[fact.kind].slots.flatMap((slot) => {
    switch (slot.type) {
      case 'tuple':
      case 'list':
        return [pointList(fields[slot.key])]
      case 'points':
        return [slot.keys.map((key) => pointName(fields[key]))]
      case 'tuples': {
        const tuples = Array.isArray(fields[slot.key]) ? (fields[slot.key] as unknown[]) : []
        return tuples.map(pointList)
      }
    }
  })
}

const fit = (names: readonly string[] | undefined, size: number): string[] =>
  Array.from({ length: size }, (_, i) => names?.[i] ?? '')

/**
 * The fact of `kind` whose boxes hold `boxes`. Boxes are cut or padded with
 * '' to their size, so a half-typed row is still a fact (one the schema
 * rejects until it is finished).
 */
export function buildProofFact(
  kind: GeometryProofKind,
  boxes: readonly (readonly string[])[],
  degrees?: number,
): GeometryProofFact {
  const spec = PROOF_KIND_SPECS[kind]
  const fields = proofSlotBoxes(kind, boxes.length).reduce<Record<string, unknown>>(
    (acc, { slot, start, count }) => {
      switch (slot.type) {
        case 'tuple':
          return { ...acc, [slot.key]: fit(boxes[start], slot.size) }
        case 'list':
          return { ...acc, [slot.key]: (boxes[start] ?? []).filter(Boolean) }
        case 'points': {
          const names = fit(boxes[start], slot.keys.length)
          return { ...acc, ...Object.fromEntries(slot.keys.map((key, i) => [key, names[i]])) }
        }
        case 'tuples':
          return {
            ...acc,
            [slot.key]: Array.from({ length: count }, (_, i) => fit(boxes[start + i], slot.size)),
          }
      }
    },
    { kind },
  )
  const withDegrees = spec.degrees && degrees !== undefined ? { ...fields, degrees } : fields
  return withDegrees as unknown as GeometryProofFact
}

/** A new row of `kind` with empty boxes. */
export const emptyProofFact = (kind: GeometryProofKind): GeometryProofFact =>
  buildProofFact(kind, [])

/** The size in degrees a fact carries, if its kind has one. */
export const proofFactDegrees = (fact: GeometryProofFact): number | undefined =>
  'degrees' in fact ? fact.degrees : undefined

/** The same row as another kind, keeping the letters box by box (and the degrees). */
export const changeProofFactKind = (
  fact: GeometryProofFact,
  kind: GeometryProofKind,
): GeometryProofFact => buildProofFact(kind, proofFactBoxes(fact), proofFactDegrees(fact))

const SKIPPED_IN_BOX = /[\s,;∠△]/g

/**
 * The point names typed in a letter box. The drawing's names are matched
 * longest first (so "A1B" reads A1, B when the drawing has A1), in any case.
 * Anything else is read one character at a time, so a stray letter still
 * shows up to be flagged. Spaces, commas and ∠ △ are skipped.
 */
export function parseProofLetters(text: string, pointNames: readonly string[]): string[] {
  const names = pointNames.filter(Boolean).sort((a, b) => b.length - a.length)
  const chars = text.replace(SKIPPED_IN_BOX, '')
  const out: string[] = []
  let i = 0
  while (i < chars.length) {
    const rest = chars.slice(i)
    const match =
      names.find((name) => rest.startsWith(name)) ??
      names.find((name) => rest.toUpperCase().startsWith(name.toUpperCase()))
    out.push(match ?? rest[0])
    i += match ? match.length : 1
  }
  return out
}

/** A fact as one line of text: "AB = CD", "∠ABC = 40°", "מקבילית ABCD". */
export function formatProofFact(fact: GeometryProofFact): string {
  const spec = PROOF_KIND_SPECS[fact.kind]
  const boxes = proofFactBoxes(fact)
  const degrees = proofFactDegrees(fact)
  if (spec.slots.length === 1 && !spec.degrees) return `${spec.label} ${boxes[0]?.join('') ?? ''}`
  const parts = proofSlotBoxes(fact.kind, boxes.length).flatMap(({ slot, start, count }) => {
    const letters = boxes
      .slice(start, start + count)
      .map((names) => `${slot.symbol ?? ''}${names.join('')}`)
      .join(' + ')
    return slot.after ? [letters, slot.after] : [letters]
  })
  return [...parts, ...(degrees !== undefined ? [`${degrees}°`] : [])].join(' ')
}
