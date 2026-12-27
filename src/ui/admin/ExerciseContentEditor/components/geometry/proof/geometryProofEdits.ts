import type { GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'
import type {
  GeometryProofFact,
  GeometryProofV1,
} from '@/infra/contracts/graphics/geometry-proof.v1'
import {
  PROOF_KIND_SPECS,
  emptyProofFact,
  proofFactDegrees,
  proofSlotSize,
  type GeometryProofKind,
  type ProofSlot,
} from '@/infra/utils/graphics/geometry-proof-kinds'

/**
 * Edits to a drawing's `proof`. A proof always has a goal: removing the last
 * one removes the `proof` key, and the drawing is a picture again.
 */

export type ProofList = 'goals' | 'givens'
export type ProofMode = NonNullable<GeometryProofV1['mode']>

export const DEFAULT_PROOF_KIND: GeometryProofKind = 'segment_eq'

/** The drawing with `proof` set, or without the key when `proof` is undefined. */
export function withGeometryProof(
  spec: GeometrySpecV1,
  proof: GeometryProofV1 | undefined,
): GeometrySpecV1 {
  const { proof: _previous, ...drawing } = spec
  return proof ? { ...drawing, proof } : drawing
}

/** A proof with one empty goal, for a drawing that had none. */
export const startProof = (): GeometryProofV1 => ({ goals: [emptyProofFact(DEFAULT_PROOF_KIND)] })

const factsOf = (proof: GeometryProofV1, list: ProofList): GeometryProofFact[] =>
  list === 'goals' ? proof.goals : (proof.givens ?? [])

function withFacts(
  proof: GeometryProofV1,
  list: ProofList,
  facts: GeometryProofFact[],
): GeometryProofV1 | undefined {
  if (list === 'goals') return facts.length > 0 ? { ...proof, goals: facts } : undefined
  const { givens: _previous, ...rest } = proof
  return facts.length > 0 ? { ...rest, givens: facts } : rest
}

export function addProofFact(proof: GeometryProofV1, list: ProofList): GeometryProofV1 {
  return { ...proof, [list]: [...factsOf(proof, list), emptyProofFact(DEFAULT_PROOF_KIND)] }
}

/** Undefined when the last goal goes: there is no proof left. */
export function removeProofFact(
  proof: GeometryProofV1,
  list: ProofList,
  index: number,
): GeometryProofV1 | undefined {
  return withFacts(
    proof,
    list,
    factsOf(proof, list).filter((_, i) => i !== index),
  )
}

export function replaceProofFact(
  proof: GeometryProofV1,
  list: ProofList,
  index: number,
  fact: GeometryProofFact,
): GeometryProofV1 {
  const facts = factsOf(proof, list).map((current, i) => (i === index ? fact : current))
  return { ...proof, [list]: facts }
}

/** `hard` is the default, so it is stored as no `mode` at all. */
export function setProofMode(proof: GeometryProofV1, mode: ProofMode): GeometryProofV1 {
  const { mode: _previous, ...rest } = proof
  return mode === 'hard' ? rest : { ...rest, mode }
}

/** What is wrong with the letters in a box, or null. */
export function proofBoxIssue(
  slot: ProofSlot,
  names: readonly string[],
  pointNames: ReadonlySet<string>,
): string | null {
  const typed = names.filter(Boolean)
  const unknown = typed.find((name) => !pointNames.has(name))
  if (unknown) return `"${unknown}" is not in the drawing`
  const size = proofSlotSize(slot)
  if (size === undefined) {
    const min = slot.type === 'list' ? slot.min : 0
    return typed.length < min ? `Needs at least ${min} points` : null
  }
  if (typed.length < size) return size === 1 ? 'Needs a point' : `Needs ${size} points`
  return null
}

/** What is wrong with a fact's degrees, or null (also for kinds without degrees). */
export function proofDegreesIssue(fact: GeometryProofFact): string | null {
  if (!PROOF_KIND_SPECS[fact.kind].degrees) return null
  const degrees = proofFactDegrees(fact)
  if (degrees === undefined || !Number.isFinite(degrees)) return 'Enter the degrees'
  if (degrees <= 0 || degrees > 360) return 'Degrees must be above 0 and at most 360'
  return null
}
