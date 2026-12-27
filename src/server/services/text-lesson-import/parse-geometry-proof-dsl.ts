/**
 * The proof part of the Hebrew geometry DSL (see parse-geometry-dsl.ts):
 * givens and goals under their own headers, one fact per row. Written by
 * geometry-spec-to-dsl.ts, so a proof survives export and reimport.
 *
 *   --- הוכחה: נתון ---
 *   * ישרים מקבילים | AB | CD
 *   * אמצע קטע | M | BC
 *   --- הוכחה: צריך להוכיח ---
 *   * קטעים שווים | AM | MD
 *   * גודל זווית | ABC | 40°
 *   * מצב: קל
 *
 * A row is the fact kind's Hebrew name (geometry-proof-kinds.ts), a field
 * per letter box, then the degrees for kinds that have them. `מצב` is the
 * mode the student starts in: קשה (the default) or קל.
 */
import {
  GeometryProofFactSchema,
  geometryProofFactPoints,
  type GeometryProofFact,
  type GeometryProofV1,
} from '@/infra/contracts/graphics/geometry-proof.v1'
import {
  PROOF_KIND_SPECS,
  buildProofFact,
  parseProofLetters,
  proofFactBoxes,
  proofKindByLabel,
} from '@/infra/utils/graphics/geometry-proof-kinds'

export const PROOF_GIVENS_HEADER = '--- הוכחה: נתון ---'
export const PROOF_GOALS_HEADER = '--- הוכחה: צריך להוכיח ---'
export const PROOF_MODE_FIELD = 'מצב'
export const PROOF_MODE_HE: Record<NonNullable<GeometryProofV1['mode']>, string> = {
  easy: 'קל',
  hard: 'קשה',
}

export type ProofDslGroup = 'proof_givens' | 'proof_goals'

export interface ProofDslRow {
  group: ProofDslGroup
  /** Everything before the first `|`. */
  head: string
  fields: string[]
  raw: string
}

/** The proof group a `--- … ---` header opens, or null when it isn't a proof header. */
export function proofGroupForHeader(header: string): ProofDslGroup | null {
  const text = header.trim()
  if (!text.startsWith('הוכחה')) return null
  return text.includes('להוכיח') ? 'proof_goals' : 'proof_givens'
}

const DEGREES_RE = /^(\d+(?:\.\d+)?)\s*°?$/
const MODE_RE = new RegExp(`^${PROOF_MODE_FIELD}\\s*:?\\s*(.*)$`)

/** A fact row, or null when it doesn't read as exactly one fact. */
function parseFactRow(row: ProofDslRow, pointNames: readonly string[]): GeometryProofFact | null {
  const kind = proofKindByLabel(row.head.replace(/:\s*$/, ''))
  if (!kind) return null
  const hasDegrees = PROOF_KIND_SPECS[kind].degrees === true
  const degreesMatch = hasDegrees ? row.fields[row.fields.length - 1]?.match(DEGREES_RE) : undefined
  if (hasDegrees && !degreesMatch) return null
  const boxes = (hasDegrees ? row.fields.slice(0, -1) : row.fields).map((field) =>
    parseProofLetters(field, pointNames),
  )
  const fact = buildProofFact(kind, boxes, degreesMatch ? Number(degreesMatch[1]) : undefined)
  // Letters cut or padded to fit the kind mean the row didn't match it.
  const exact = JSON.stringify(proofFactBoxes(fact)) === JSON.stringify(boxes)
  return exact && GeometryProofFactSchema.safeParse(fact).success ? fact : null
}

/**
 * The proof from the rows under the proof headers, read once the drawing's
 * points are known. A row that doesn't parse, or names a point the drawing
 * lacks, is skipped with a warning. With no goal left there is no proof.
 */
export function buildProofFromDsl(
  rows: readonly ProofDslRow[],
  pointNames: readonly string[],
  warnings: string[],
): GeometryProofV1 | undefined {
  const known = new Set(pointNames)
  const givens: GeometryProofFact[] = []
  const goals: GeometryProofFact[] = []
  let mode: GeometryProofV1['mode']

  for (const row of rows) {
    const modeMatch = row.head.trim().match(MODE_RE)
    if (modeMatch) {
      const value = modeMatch[1].trim()
      if (value === PROOF_MODE_HE.easy) mode = 'easy'
      else if (value === PROOF_MODE_HE.hard) mode = 'hard'
      else warnings.push(`Skipped proof mode row: ${row.raw}`)
      continue
    }
    const fact = parseFactRow(row, pointNames)
    if (!fact) {
      warnings.push(`Skipped proof row: ${row.raw}`)
      continue
    }
    const missing = geometryProofFactPoints(fact).find((name) => !known.has(name))
    if (missing) {
      warnings.push(`Skipped proof row (point ${missing} is not in the drawing): ${row.raw}`)
      continue
    }
    if (row.group === 'proof_goals') goals.push(fact)
    else givens.push(fact)
  }

  if (goals.length === 0) {
    if (rows.length > 0) warnings.push('Proof has no goal; the drawing is imported without it')
    return undefined
  }
  return {
    ...(givens.length > 0 ? { givens } : {}),
    goals,
    ...(mode ? { mode } : {}),
  }
}
