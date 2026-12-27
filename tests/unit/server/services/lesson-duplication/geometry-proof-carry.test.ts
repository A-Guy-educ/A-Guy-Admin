import { describe, expect, it } from 'vitest'
import type { GeometryProofV1 } from '@/infra/contracts/graphics/geometry-proof.v1'
import { ContentSchema } from '@/server/payload/collections/Exercises/schemas'
import { carryGeometryProofs } from '@/server/services/lesson-duplication/geometry-proof-carry'

const proof: GeometryProofV1 = {
  givens: [{ kind: 'midpoint', m: 'M', a: 'B', b: 'C' }],
  goals: [{ kind: 'segment_eq', a: ['B', 'M'], b: ['M', 'C'] }],
  mode: 'easy',
}

const geometryBlock = (id: string, pointNames: string[], withProof?: GeometryProofV1) => ({
  id,
  type: 'question_geometry',
  prompt: { type: 'rich_text', format: 'md-math-v1', value: 'הוכיחו', mediaIds: [] },
  layout: 'textRight',
  geometry: {
    kind: 'euclidean',
    canvas: { width: 400, height: 300 },
    elements: {
      points: pointNames.map((name, i) => ({ name, x: i, y: i })),
      lines: [],
      circles: [],
      angles: [],
    },
    ...(withProof ? { proof: withProof } : {}),
  },
})

const proofOf = (block: unknown) => (block as { geometry: { proof?: unknown } }).geometry.proof

describe('carryGeometryProofs', () => {
  it('puts back a proof the variation dropped', () => {
    const source = [geometryBlock('g1', ['B', 'C', 'M'], proof)]
    const output = [geometryBlock('g1', ['B', 'C', 'M'])]
    expect(proofOf(carryGeometryProofs(source, output)[0])).toEqual(proof)
  })

  it('keeps the proof the variation returned', () => {
    const returned: GeometryProofV1 = {
      goals: [{ kind: 'segment_eq', a: ['B', 'C'], b: ['C', 'M'] }],
    }
    const source = [geometryBlock('g1', ['B', 'C', 'M'], proof)]
    const output = [geometryBlock('g1', ['B', 'C', 'M'], returned)]
    expect(proofOf(carryGeometryProofs(source, output)[0])).toEqual(returned)
  })

  it('leaves a redrawn drawing without the old proof when its points changed', () => {
    const source = [geometryBlock('g1', ['B', 'C', 'M'], proof)]
    const output = [geometryBlock('g1', ['P', 'Q', 'R'])]
    expect(proofOf(carryGeometryProofs(source, output)[0])).toBeUndefined()
  })

  it('matches blocks by id and leaves other blocks alone', () => {
    const source = [geometryBlock('g1', ['B', 'C', 'M'], proof)]
    const other = geometryBlock('g2', ['B', 'C', 'M'])
    const text = { id: 'g1', type: 'rich_text', value: 'x' }
    const [outOther, outText] = carryGeometryProofs(source, [other, text])
    expect(proofOf(outOther)).toBeUndefined()
    expect(outText).toBe(text)
  })

  it('does not change the blocks it is given', () => {
    const output = [geometryBlock('g1', ['B', 'C', 'M'])]
    carryGeometryProofs([geometryBlock('g1', ['B', 'C', 'M'], proof)], output)
    expect(proofOf(output[0])).toBeUndefined()
  })
})

describe('duplicated content keeps proof', () => {
  it('passes the content schema the AI output is cleaned against, proof intact', () => {
    const block = {
      ...geometryBlock('g1', ['B', 'C', 'M'], proof),
      hint: { type: 'rich_text', format: 'md-math-v1', value: 'רמז', mediaIds: [] },
    }
    const result = ContentSchema.safeParse({ blocks: [block] })
    expect(result.success).toBe(true)
    expect(proofOf(result.data?.blocks[0])).toEqual(proof)
  })
})
