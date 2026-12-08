/**
 * Reading a saved system answer. Answers come back from browser storage
 * unvalidated, so only moves of the right shape are replayed.
 */
import { z } from 'zod'
import { SYSTEM_METHODS, type SystemMethod, type SystemMove } from './system_types'

const FractionSchema = z.object({ n: z.number().int(), d: z.number().int().positive() })
const IndexSchema = z.union([z.literal(0), z.literal(1)])

const OperationSchema = z.union([
  z.object({
    kind: z.enum(['add_number', 'add_x', 'add_x2', 'multiply', 'divide']),
    value: FractionSchema,
  }),
  z.object({ kind: z.enum(['collect', 'expand', 'factor', 'zero_product', 'sqrt']) }),
])

const SystemMoveSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('isolate'), index: IndexSchema, letter: z.enum(['x', 'y']) }),
  z.object({ kind: z.literal('substitute'), from: IndexSchema }),
  z.object({ kind: z.literal('scale'), index: IndexSchema, value: FractionSchema }),
  z.object({
    kind: z.literal('combine'),
    first: IndexSchema,
    sign: z.union([z.literal(1), z.literal(-1)]),
  }),
  z.object({ kind: z.literal('back'), into: IndexSchema }),
  z.object({ kind: z.literal('step'), op: OperationSchema }),
])

/** The saved moves up to the first one that cannot be read. */
export function readSavedMoves(raw: unknown): SystemMove[] {
  if (!Array.isArray(raw)) return []
  const first = raw.findIndex((item) => !SystemMoveSchema.safeParse(item).success)
  const readable = first < 0 ? raw : raw.slice(0, first)
  return readable.map((item) => SystemMoveSchema.parse(item))
}

export const readSavedMethod = (raw: unknown): SystemMethod | null =>
  SYSTEM_METHODS.find((method) => method === raw) ?? null
