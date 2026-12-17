import { z } from 'zod'

/**
 * GeometryProofV1 - turns a geometry drawing into a proof the student writes
 * step by step. Lives on the drawing as `GeometrySpecV1.proof`.
 *
 * The drawing's own marks (triangles, equal-segment ticks, equal-angle arcs,
 * right-angle squares, points on lines, angle labels like 40°) are already
 * facts. `givens` adds what the drawing can't show (parallels, midpoints,
 * named shapes), and `goals` is what the student has to prove.
 *
 * Facts use the proof engine's shapes (`src/lib/geometry-engine/types.ts`),
 * with point names from the drawing.
 */

const PointNameSchema = z.string().min(1)
const SegmentSchema = z.tuple([PointNameSchema, PointNameSchema])
/** [end of one ray, vertex, end of the other]. */
const AngleSchema = z.tuple([PointNameSchema, PointNameSchema, PointNameSchema])
/** Vertices in order; for congruence and similarity the order says which matches which. */
const TriangleSchema = z.tuple([PointNameSchema, PointNameSchema, PointNameSchema])
/** Vertices walked around the shape. */
const QuadSchema = z.tuple([PointNameSchema, PointNameSchema, PointNameSchema, PointNameSchema])
const DegreesSchema = z.number().positive().max(360)

const segmentPair = { a: SegmentSchema, b: SegmentSchema }
const trianglePair = { t1: TriangleSchema, t2: TriangleSchema }

export const GeometryProofFactSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('segment_eq'), ...segmentPair }).strict(),
  z.object({ kind: z.literal('angle_eq'), a: AngleSchema, b: AngleSchema }).strict(),
  z
    .object({ kind: z.literal('angle_measure'), angle: AngleSchema, degrees: DegreesSchema })
    .strict(),
  z
    .object({
      kind: z.literal('angle_sum'),
      angles: z.array(AngleSchema).min(2),
      degrees: DegreesSchema,
    })
    .strict(),
  z.object({ kind: z.literal('triangle_congruent'), ...trianglePair }).strict(),
  z.object({ kind: z.literal('triangle_similar'), ...trianglePair }).strict(),
  z.object({ kind: z.literal('parallel'), ...segmentPair }).strict(),
  z.object({ kind: z.literal('perpendicular'), ...segmentPair }).strict(),
  z.object({ kind: z.literal('segment_exists'), s: SegmentSchema }).strict(),
  z.object({ kind: z.literal('triangle_exists'), t: TriangleSchema }).strict(),
  z.object({ kind: z.literal('collinear'), points: z.array(PointNameSchema).min(3) }).strict(),
  z
    .object({
      kind: z.literal('between'),
      a: PointNameSchema,
      m: PointNameSchema,
      b: PointNameSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('midpoint'),
      m: PointNameSchema,
      a: PointNameSchema,
      b: PointNameSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('ray_between'),
      vertex: PointNameSchema,
      a: PointNameSchema,
      m: PointNameSchema,
      b: PointNameSchema,
    })
    .strict(),
  /** Apex first: AB = AC. */
  z.object({ kind: z.literal('isosceles'), t: TriangleSchema }).strict(),
  z.object({ kind: z.literal('parallelogram'), q: QuadSchema }).strict(),
  z.object({ kind: z.literal('rectangle'), q: QuadSchema }).strict(),
  z.object({ kind: z.literal('rhombus'), q: QuadSchema }).strict(),
  z.object({ kind: z.literal('square'), q: QuadSchema }).strict(),
  /** Bases first and last: AB ∥ CD. */
  z.object({ kind: z.literal('trapezoid'), q: QuadSchema }).strict(),
  z.object({ kind: z.literal('trapezoid_isosceles'), q: QuadSchema }).strict(),
])

export const GeometryProofSchema = z
  .object({
    /** Facts the drawing can't show. */
    givens: z.array(GeometryProofFactSchema).optional(),
    /** What the student proves; done when every goal is proved. */
    goals: z.array(GeometryProofFactSchema).min(1),
    /**
     * The mode the student starts in; they can switch. `hard` (default): the
     * student picks the reason for each claim. `easy`: the engine finds it.
     */
    mode: z.enum(['easy', 'hard']).optional(),
  })
  .strict()

export type GeometryProofFact = z.infer<typeof GeometryProofFactSchema>
export type GeometryProofV1 = z.infer<typeof GeometryProofSchema>

/** Every point name a fact mentions. */
export function geometryProofFactPoints(fact: GeometryProofFact): string[] {
  return Object.entries(fact)
    .filter(([key]) => key !== 'kind' && key !== 'degrees')
    .flatMap(([, value]) => [value].flat(2) as string[])
}
