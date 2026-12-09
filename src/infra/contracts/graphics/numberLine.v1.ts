import { z } from 'zod'
import { AxisSpecV1Schema } from './axis.v1'

/**
 * NumberLineSpecV1 - a single number line: from `min` to `max` with a tick
 * every `step`. Numbers are kept as typed ("1/3", "-2", "0.5") so fractions
 * stay exact. Every tick shows its number unless listed in `hidden`.
 */
export const NumberFormatSchema = z.enum(['fraction', 'mixed', 'decimal'])

export const NumberLineSpecV1Schema = z
  .object({
    kind: z.literal('numberLine'),
    min: z.string().trim().min(1).max(20),
    max: z.string().trim().min(1).max(20),
    step: z.string().trim().min(1).max(20),
    /** Ticks drawn without their number, by value ("1/4"). */
    hidden: z.array(z.string().max(20)).optional(),
    /** How tick numbers are written; fractions when absent. */
    format: NumberFormatSchema.optional(),
    /** Kept for parity with the plane's flag; a number line has nothing to drag. */
    interactive: z.boolean().optional(),
  })
  .strict()

export type NumberFormat = z.infer<typeof NumberFormatSchema>
export type NumberLineSpecV1 = z.infer<typeof NumberLineSpecV1Schema>

/** What an axis block draws: a coordinate plane or a number line. */
export const AxisBlockSpecSchema = z.discriminatedUnion('kind', [
  AxisSpecV1Schema,
  NumberLineSpecV1Schema,
])
