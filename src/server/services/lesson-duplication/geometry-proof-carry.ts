import {
  geometryProofFactPoints,
  type GeometryProofV1,
} from '@/infra/contracts/graphics/geometry-proof.v1'

interface GeometryBlockLike {
  id?: unknown
  type?: unknown
  geometry?: { proof?: GeometryProofV1; elements?: { points?: Array<{ name?: unknown }> } }
}

const asGeometryBlock = (block: unknown): GeometryBlockLike | null => {
  const b = block as GeometryBlockLike | null
  return b && typeof b === 'object' && b.type === 'question_geometry' && typeof b.id === 'string'
    ? b
    : null
}

/**
 * Puts back a geometry proof that an AI variation dropped. A
 * `question_geometry` block whose source block (same id) had
 * `geometry.proof` gets it again, as long as its drawing still has every
 * point the proof names. A proof the AI returned is left alone (the
 * structural validator checks it); a drawing whose points changed stays
 * without one, since the old facts wouldn't fit it.
 */
export function carryGeometryProofs(sourceBlocks: unknown[], outputBlocks: unknown[]): unknown[] {
  const proofs = new Map<unknown, GeometryProofV1>()
  for (const block of sourceBlocks) {
    const source = asGeometryBlock(block)
    if (source?.geometry?.proof) proofs.set(source.id, source.geometry.proof)
  }
  if (proofs.size === 0) return outputBlocks

  return outputBlocks.map((block) => {
    const output = asGeometryBlock(block)
    const proof = output ? proofs.get(output.id) : undefined
    if (!output?.geometry || !proof || output.geometry.proof) return block
    const names = new Set((output.geometry.elements?.points ?? []).map((p) => p?.name))
    const facts = [...(proof.givens ?? []), ...proof.goals]
    if (!facts.flatMap(geometryProofFactPoints).every((name) => names.has(name))) return block
    return { ...output, geometry: { ...output.geometry, proof } }
  })
}
