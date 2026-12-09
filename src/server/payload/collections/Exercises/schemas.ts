import { z } from 'zod'

// Use shared types for API surface (matching client)
// Zod schemas are used for validation only
export type LatexBlock = import('./types').LatexBlock
export type ContentData = import('./types').ContentData

// Import graphics contracts for Geometry and Axis schemas
import { AxisSpecV1Schema } from '@/infra/contracts/graphics/axis.v1'
import { AxisBlockSpecSchema } from '@/infra/contracts/graphics/numberLine.v1'
import { GeometrySpecV1Schema } from '@/infra/contracts/graphics/geometry.v1'
import { GuidedExplanationV1Schema } from '@/infra/contracts/guided-explanation/v1'
import { analyzeAlgebra } from '@/infra/math/algebra/algebra_analysis'
import { ALGEBRA_TECHNIQUES } from '@/infra/math/algebra/algebra_types'
import { parseBlankPrompt } from '@/infra/math/blanks/blanks_prompt'
import { analyzeEquation } from '@/infra/math/equation/equation_analysis'
import { equationSourceOf } from '@/infra/math/equation/equation_source'
import { numberLineProblem } from '@/infra/math/numberline/numberline'
import { markPointsProblem } from '@/infra/math/points/points_marking'
import { resolveViewport } from '@/infra/utils/graphics/viewport-utils'
import { analyzeSystem } from '@/infra/math/system/system_analysis'
import { systemSourcesOf } from '@/infra/math/system/system_source'
import { SYSTEM_METHODS } from '@/infra/math/system/system_types'

// ---------------------------------
// Zod: Inline Rich Text (NO id)
// ---------------------------------
export const InlineRichTextSchema = z
  .object({
    type: z.literal('rich_text'),
    format: z.literal('md-math-v1'),
    value: z.string(),
    mediaIds: z.array(z.string().min(1)).default([]),
  })
  .strict()

// ---------------------------------
// Zod: Stream Rich Text Block (has id)
// ---------------------------------
export const RichTextBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('rich_text'),
    format: z.literal('md-math-v1'),
    value: z.string(),
    mediaIds: z.array(z.string().min(1)).default([]),
  })
  .strict()

// ---------------------------------
// Zod: Answer schemas by question type
// ---------------------------------

export const TrueFalseAnswerSchema = z
  .object({
    correctOptionId: z.string().optional(),
  })
  .strict()

const McqOptionSchema = z
  .object({
    id: z.string().min(1),
    // single rich_text per option
    content: InlineRichTextSchema,
  })
  .strict()

export const McqAnswerSchema = z
  .object({
    multiSelect: z.boolean().default(false),
    options: z.array(McqOptionSchema).min(2),
    correctOptionIds: z.array(z.string().min(1)).min(1),
  })
  .strict()
  .superRefine((ans, ctx) => {
    const optionIds = new Set(ans.options.map((o) => o.id))
    const missing = ans.correctOptionIds.filter((id) => !optionIds.has(id))
    if (missing.length > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `correctOptionIds contains unknown option ids: ${missing.join(', ')}`,
        path: ['correctOptionIds'],
      })
    }
    if (!ans.multiSelect && ans.correctOptionIds.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'When multiSelect=false, correctOptionIds must contain exactly 1 id.',
        path: ['correctOptionIds'],
      })
    }
  })

// A choice blank lists 2–4 choices; its one accepted answer is the right choice.
const BLANK_MAX_CHOICES = 4
const BLANK_MAX_COUNT = 12

export const FillBlankSchema = z
  .object({
    acceptedAnswers: z.array(z.string().trim().min(1)).min(1),
    choices: z.array(z.string().trim().min(1)).min(2).max(BLANK_MAX_CHOICES).optional(),
  })
  .strict()
  .superRefine((blank, ctx) => {
    if (!blank.choices) return
    if (new Set(blank.choices).size !== blank.choices.length) {
      ctx.addIssue({ code: 'custom', message: 'Choices must differ', path: ['choices'] })
    }
    const [right, ...more] = blank.acceptedAnswers
    if (more.length || !blank.choices.includes(right)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Mark exactly one choice as right',
        path: ['acceptedAnswers'],
      })
    }
  })

export const FreeResponseAnswerSchema = z
  .object({
    acceptedAnswers: z.array(z.string().min(1)).min(1),
    blanks: z.array(FillBlankSchema).min(1).max(BLANK_MAX_COUNT).optional(),
  })
  .strict()

// ---------------------------------
// Zod: Question blocks
// ---------------------------------

// Forward reference — attachment schema is defined further down so it can
// reuse GraphLayoutSchema, DisplaySizeSchema, and the graphics contracts.
// We can't import ahead of definition in a single file, but z.lazy() gives
// us a runtime pointer that resolves later.
const AttachmentLazySchema = z.lazy(() => QuestionAttachmentSchema)

// True/False variant of question_select
const QuestionSelectTrueFalseSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_select'),
    variant: z.literal('true_false'),
    selectionMode: z.literal('single'),
    prompt: InlineRichTextSchema,
    options: z.tuple([
      z.object({
        id: z.literal('true'),
        value: z.literal(true),
        label: InlineRichTextSchema,
      }),
      z.object({
        id: z.literal('false'),
        value: z.literal(false),
        label: InlineRichTextSchema,
      }),
    ]),
    answer: TrueFalseAnswerSchema,

    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
    attachment: AttachmentLazySchema.optional(),
  })
  .strict()

// MCQ variant of question_select
const QuestionSelectMcqSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_select'),
    variant: z.literal('mcq'),
    selectionMode: z.enum(['single', 'multiple']),
    prompt: InlineRichTextSchema,
    answer: McqAnswerSchema,

    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
    attachment: AttachmentLazySchema.optional(),
  })
  .strict()

// Union of all question_select variants
export const QuestionSelectBlockSchema = z.discriminatedUnion('variant', [
  QuestionSelectTrueFalseSchema,
  QuestionSelectMcqSchema,
])

export const QuestionFreeResponseBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_free_response'),
    prompt: InlineRichTextSchema,
    answer: FreeResponseAnswerSchema,

    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
    attachment: AttachmentLazySchema.optional(),
  })
  .strict()
  .superRefine((block, ctx) => {
    const blanks = block.answer.blanks
    if (!blanks) return
    const { parts, nested } = parseBlankPrompt(block.prompt.value)
    const count = parts.filter((part) => part.kind === 'blank').length
    if (count !== blanks.length) {
      ctx.addIssue({
        code: 'custom',
        message: `The prompt has ${count} blank(s) (___) but ${blanks.length} answer(s)`,
        path: ['answer', 'blanks'],
      })
    }
    for (const index of nested) {
      ctx.addIssue({
        code: 'custom',
        message: `Blank ${index + 1} is inside { } in a formula; move it out of the fraction or root`,
        path: ['prompt'],
      })
    }
  })

// ---------------------------------
// Zod: Latex Block
// ---------------------------------
const LatexBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('latex'),
    latex: z.string().min(1),
    renderMode: z.enum(['block', 'inline']).default('block'),
  })
  .strict()

// ---------------------------------
// Zod: Table Answer Schema
// ---------------------------------
const TableAnswerSchema = z
  .record(z.string(), z.string())
  .refine((answers) => {
    const keyRegex = /^\d+-\d+$/
    for (const key of Object.keys(answers)) {
      if (!keyRegex.test(key)) {
        return false
      }
    }
    return true
  }, 'Answer keys must be in format "rowIdx-colIdx" (e.g., "0-1")')
  .optional()

// ---------------------------------
// Zod: Table Block
// ---------------------------------
const TableBlockSchema = z
  .object({
    solutionFill: z.boolean().default(false),
    headers: z.array(z.string()).min(1),
    rowsData: z.array(z.array(z.string())).min(1),
    answers: TableAnswerSchema,
    showBorders: z.boolean().default(true),
    showHeader: z.boolean().default(true),
    columnAlignment: z.array(z.enum(['left', 'center', 'right'])).optional(),
  })
  .strict()
  .superRefine((table, ctx) => {
    const headerCount = table.headers.length

    for (let rowIdx = 0; rowIdx < table.rowsData.length; rowIdx++) {
      const row = table.rowsData[rowIdx]
      if (row.length !== headerCount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Row ${rowIdx} has ${row.length} cells, but headers define ${headerCount} columns`,
          path: ['rowsData', rowIdx],
        })
      }
    }

    if (table.columnAlignment && table.columnAlignment.length !== headerCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `columnAlignment has ${table.columnAlignment.length} items, but headers define ${headerCount} columns`,
        path: ['columnAlignment'],
      })
    }

    // Validate answer keys are within table bounds
    for (const [key] of Object.entries(table.answers || {})) {
      const [rowIdx, colIdx] = key.split('-').map(Number)

      if (rowIdx >= table.rowsData.length || colIdx >= headerCount) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Answer key "${key}" references out-of-bounds cell`,
          path: ['answers', key],
        })
      }
    }
  })

// ---------------------------------
// Zod: Question Table Block
// ---------------------------------
export const QuestionTableBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_table'),
    prompt: InlineRichTextSchema,
    table: TableBlockSchema,
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
    attachment: AttachmentLazySchema.optional(),
  })
  .strict()

// ---------------------------------
// Zod: Matching Option Schema
// ---------------------------------
const MatchingOptionSchema = z
  .object({
    id: z.string().min(1),
    content: InlineRichTextSchema,
  })
  .strict()

// ---------------------------------
// Zod: Matching Pair Schema (answer)
// ---------------------------------
const MatchingPairSchema = z
  .object({
    optionId: z.string().min(1),
    matchId: z.string().min(1),
  })
  .strict()

// ---------------------------------
// Zod: Question Matching Block Schema
// ---------------------------------
export const QuestionMatchingBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_matching'),
    prompt: InlineRichTextSchema,
    leftColumn: z.array(MatchingOptionSchema).min(2),
    rightColumn: z.array(MatchingOptionSchema).min(2),
    correctPairs: z.array(MatchingPairSchema).min(1),
    shuffleRightColumn: z.boolean().default(true),
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
    attachment: AttachmentLazySchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    // Validate all option IDs exist in their respective columns
    const leftIds = new Set(data.leftColumn.map((o) => o.id))
    const rightIds = new Set(data.rightColumn.map((o) => o.id))

    for (const pair of data.correctPairs) {
      if (!leftIds.has(pair.optionId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `correctPairs contains unknown optionId: ${pair.optionId}`,
          path: ['correctPairs'],
        })
      }
      if (!rightIds.has(pair.matchId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `correctPairs contains unknown matchId: ${pair.matchId}`,
          path: ['correctPairs'],
        })
      }
    }
  })

// ---------------------------------
// Zod: Question Equation Block Schema
// ---------------------------------
const EquationMathSchema = z
  .string()
  .trim()
  .min(1)
  .refine((value) => !value.includes('$'), 'Write LaTeX without $ delimiters')

const EquationSidesSchema = z
  .object({
    left: EquationMathSchema,
    right: EquationMathSchema,
  })
  .strict()

const EquationOptionSchema = z
  .object({
    id: z.string().min(1),
    label: EquationMathSchema,
  })
  .strict()

const EquationStepSchema = z
  .object({
    id: z.string().min(1),
    options: z.array(EquationOptionSchema).min(2),
    correctOptionId: z.string().min(1),
    result: EquationSidesSchema,
  })
  .strict()
  .superRefine((step, ctx) => {
    const optionIds = new Set(step.options.map((o) => o.id))
    if (optionIds.size !== step.options.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Option IDs must be unique within a step',
        path: ['options'],
      })
    }
    if (!optionIds.has(step.correctOptionId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `correctOptionId references unknown option: ${step.correctOptionId}`,
        path: ['correctOptionId'],
      })
    }
  })

const EquationCoefficientSchema = z.number().int().min(-999).max(999)

const LinearEquationSchema = z
  .object({
    a: EquationCoefficientSchema,
    b: EquationCoefficientSchema,
    c: EquationCoefficientSchema,
    d: EquationCoefficientSchema,
  })
  .strict()

export const QuestionEquationBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_equation'),
    prompt: InlineRichTextSchema,
    mode: z.enum(['steps', 'dynamic', 'system']).optional(),
    equation: EquationSidesSchema,
    steps: z.array(EquationStepSchema),
    source: z.string().trim().min(1).max(300).optional(),
    linear: LinearEquationSchema.optional(),
    secondSource: z.string().trim().min(1).max(300).optional(),
    systemMethod: z.enum(SYSTEM_METHODS).optional(),
    startLevel: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
    optionCount: z.union([z.literal(2), z.literal(3)]).optional(),
    autoLevel: z.boolean().optional(),
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
  })
  .strict()
  .superRefine((block, ctx) => {
    if (block.mode === 'system') {
      const sources = systemSourcesOf(block)
      const analysis = sources ? analyzeSystem(sources, block.systemMethod ?? null) : null
      if (!analysis?.ok) {
        ctx.addIssue({
          code: 'custom',
          message: analysis ? analysis.error : 'Type both equations',
          path: [sources || !block.source?.trim() ? 'source' : 'secondSource'],
        })
      }
      return
    }
    if (block.mode !== 'dynamic') {
      if (block.steps.length === 0) {
        ctx.addIssue({ code: 'custom', message: 'Add at least one step', path: ['steps'] })
      }
      return
    }
    const source = equationSourceOf(block)
    const analysis = source ? analyzeEquation(source) : null
    if (!analysis?.ok) {
      ctx.addIssue({
        code: 'custom',
        message: analysis ? analysis.error : 'Type the equation',
        path: ['source'],
      })
    }
  })

// ---------------------------------
// Zod: Question Algebra Block Schema
// ---------------------------------
export const QuestionAlgebraBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_algebra'),
    prompt: InlineRichTextSchema,
    technique: z.enum(ALGEBRA_TECHNIQUES),
    source: z.string().trim().min(1).max(300),
    startLevel: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    optionCount: z.union([z.literal(2), z.literal(3)]).optional(),
    autoLevel: z.boolean().optional(),
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
  })
  .strict()
  .superRefine((block, ctx) => {
    const analysis = analyzeAlgebra(block.source, block.technique)
    if (!analysis.ok) {
      ctx.addIssue({ code: 'custom', message: analysis.error, path: ['source'] })
    }
  })

// ---------------------------------
// Zod: Question Proof Block Schema
// ---------------------------------
// Two-column claim/reason table. A blank cell ('') with an options entry is a
// dropdown; its answer is the text of the correct option.
const PROOF_MAX_OPTIONS = 3

const ProofTableSchema = z
  .object({
    headers: z.array(z.string()).length(2),
    rowsData: z.array(z.array(z.string()).length(2)).min(1),
    answers: TableAnswerSchema.unwrap(),
    options: z.record(z.string(), z.array(z.string().trim().min(1)).min(2).max(PROOF_MAX_OPTIONS)),
  })
  .strict()
  .superRefine((table, ctx) => {
    for (const [key, options] of Object.entries(table.options)) {
      const [rowIdx, colIdx] = key.split('-').map(Number)
      if (table.rowsData[rowIdx]?.[colIdx] !== '') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Options key "${key}" must reference an empty cell`,
          path: ['options', key],
        })
      }
      if (new Set(options).size !== options.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Options for "${key}" must be unique`,
          path: ['options', key],
        })
      }
      if (!options.includes(table.answers[key] ?? '')) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Answer for "${key}" must be one of its options`,
          path: ['answers', key],
        })
      }
    }
    for (const key of Object.keys(table.answers)) {
      if (!(key in table.options)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Answer key "${key}" has no options`,
          path: ['answers', key],
        })
      }
    }
    if (Object.keys(table.options).length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A proof needs at least one blank cell',
        path: ['options'],
      })
    }
  })

export const QuestionProofBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_proof'),
    prompt: InlineRichTextSchema,
    given: InlineRichTextSchema.optional(),
    table: ProofTableSchema,
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
    showNotebook: z.boolean().optional(),
    attachment: AttachmentLazySchema.optional(),
  })
  .strict()

// ---------------------------------
// Zod: SVG Hotspot Schema
// ---------------------------------
const SvgHotspotSchema = z
  .object({
    id: z.string().min(1),
    selector: z.string().min(1),
    label: z.string().optional(),
  })
  .strict()

// ---------------------------------
// Zod: SVG Content Schema (raw markup + optional metadata)
// Shared by the standalone `svg` block and the `attachment.svg` field.
// Kept without `id`/`type` so it can be embedded as a plain object.
// ---------------------------------
const SvgContentSchema = z
  .object({
    value: z.string().min(1),
    altText: z.string().optional(),
    caption: InlineRichTextSchema.optional(),
  })
  .strict()

// ---------------------------------
// Zod: SVG Block Schema
// ---------------------------------
const SvgBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('svg'),
    value: z.string().min(1),
    altText: z.string().optional(),
    caption: InlineRichTextSchema.optional(),
    interactive: z.boolean().optional(),
    hotspots: z.array(SvgHotspotSchema).optional(),
    correctHotspotIds: z.array(z.string().min(1)).optional(),
    displaySize: z.enum(['xsmall', 'small', 'medium', 'large', 'full']).default('full').optional(),
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.correctHotspotIds && data.hotspots) {
      const hotspotIds = new Set(data.hotspots.map((h) => h.id))
      for (const id of data.correctHotspotIds) {
        if (!hotspotIds.has(id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `correctHotspotIds contains unknown hotspot id: ${id}`,
            path: ['correctHotspotIds'],
          })
        }
      }
    }
    if (data.interactive && (!data.hotspots || data.hotspots.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Interactive SVG must have at least one hotspot',
        path: ['hotspots'],
      })
    }
  })

// ---------------------------------
// Zod: Question Answer Schema (used by Geometry + Axis)
// ---------------------------------
const QuestionAnswerSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('numeric'),
      value: z.number(),
      tolerance: z.number().positive().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('mcq'),
      options: z.array(McqOptionSchema).min(2),
      correctOptionIds: z.array(z.string().min(1)).min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal('free_response'),
      acceptedAnswers: z.array(z.string().min(1)).min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal('point'),
      x: z.number(),
      y: z.number(),
      tolerance: z.number().positive().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('function'),
      acceptedExpressions: z.array(z.string().min(1)).min(1),
    })
    .strict(),
])

// ---------------------------------
// Zod: Axis Answer Schema (the generic answers, or points the student marks)
// ---------------------------------
const MarkPointSchema = z
  .object({
    x: z.number(),
    y: z.number(),
    label: z.string().trim().min(1).max(3).optional(),
  })
  .strict()

const AxisAnswerSchema = z.discriminatedUnion('kind', [
  ...QuestionAnswerSchema.options,
  z
    .object({
      kind: z.literal('points'),
      points: z.array(MarkPointSchema),
      snap: z.number().positive().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal('numberLine'),
      blanks: z.array(z.string().max(20)),
      marks: z.array(z.string().max(20)),
    })
    .strict(),
])

// ---------------------------------
// Zod: Graph Layout Enum
// ---------------------------------
const GraphLayoutSchema = z
  .enum(['textAbove', 'textBelow', 'textLeft', 'textRight'])
  .default('textRight')

// ---------------------------------
// Zod: Question Geometry Block Schema
// ---------------------------------
export const QuestionGeometryBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_geometry'),
    prompt: InlineRichTextSchema,
    layout: GraphLayoutSchema,
    geometry: GeometrySpecV1Schema,
    displaySize: z.enum(['xsmall', 'small', 'medium', 'large', 'full']).default('full').optional(),
    answer: QuestionAnswerSchema.optional(),
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
  })
  .strict()

// ---------------------------------
// Zod: Display Size Enum (for sketch-block width control)
// ---------------------------------
// `xsmall` (25 %) is the newer author-time option. `small` stays at 33 % for
// backwards compat with content saved before the extra option was introduced.
const DisplaySizeSchema = z
  .enum(['xsmall', 'small', 'medium', 'large', 'full'])
  .default('full')
  .optional()

// ---------------------------------
// Zod: Question Axis Block Schema
// ---------------------------------
export const QuestionAxisBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_axis'),
    prompt: InlineRichTextSchema,
    layout: GraphLayoutSchema,
    axis: AxisBlockSpecSchema,
    displaySize: DisplaySizeSchema,
    answer: AxisAnswerSchema.optional(),
    hint: InlineRichTextSchema.optional(),
    solution: InlineRichTextSchema.optional(),
    fullSolution: InlineRichTextSchema.optional(),
  })
  .strict()
  .superRefine((block, ctx) => {
    const { axis, answer } = block
    if (axis.kind === 'numberLine') {
      if (answer?.kind === 'points') {
        ctx.addIssue({ code: 'custom', message: 'Points are marked on a plane', path: ['answer'] })
        return
      }
      const problem = numberLineProblem(axis, answer?.kind === 'numberLine' ? answer : undefined)
      if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['axis'] })
      return
    }
    if (answer?.kind === 'numberLine') {
      ctx.addIssue({ code: 'custom', message: 'This answer needs a number line', path: ['answer'] })
      return
    }
    if (answer?.kind !== 'points') return
    const problem = markPointsProblem(answer, resolveViewport(axis))
    if (problem) ctx.addIssue({ code: 'custom', message: problem, path: ['answer'] })
  })

// ---------------------------------
// Zod: Question Attachment Schema
// ---------------------------------
// Optional sketch attached to a question block so the question renders
// side-by-side with an SVG / geometry / axis diagram. The attachment is
// purely visual — the parent question still owns prompt + answer + grading.
// Shapes mirror the standalone `svg`, `question_geometry`, and `question_axis`
// blocks so Web can reuse existing renderers.
export const QuestionAttachmentSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('svg'),
      layout: GraphLayoutSchema,
      svg: SvgContentSchema,
      displaySize: DisplaySizeSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('geometry'),
      layout: GraphLayoutSchema,
      geometry: GeometrySpecV1Schema,
      displaySize: DisplaySizeSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal('axis'),
      layout: GraphLayoutSchema,
      axis: AxisSpecV1Schema,
      displaySize: DisplaySizeSchema,
    })
    .strict(),
])

// ---------------------------------
// Zod: Multi-Axis Graph Item Schema (single graph within multi-axis block)
// ---------------------------------
const MultiAxisGraphItemSchema = z
  .object({
    id: z.string().min(1),
    label: z.string().min(1),
    axis: AxisSpecV1Schema,
    order: z.number().int().min(0),
  })
  .strict()

// ---------------------------------
// Zod: Question Multi-Axis Block Schema (multiple graphs in one block)
// ---------------------------------
export const QuestionMultiAxisBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('question_multi_axis'),
    prompt: InlineRichTextSchema.optional(),
    textPosition: z.enum(['above', 'below']).default('above'),
    columnsPerRow: z.union([z.literal(1), z.literal(2), z.literal(4)]).optional(),
    graphs: z.array(MultiAxisGraphItemSchema).min(1).max(4),
  })
  .strict()
  .superRefine((data, ctx) => {
    // Validate unique graph IDs
    const graphIds = data.graphs.map((g) => g.id)
    const uniqueIds = new Set(graphIds)
    if (uniqueIds.size !== graphIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Graph IDs must be unique within the multi-axis block',
        path: ['graphs'],
      })
    }
  })

// ---------------------------------
// Zod: HTML Block (WYSIWYG content stored as sanitized HTML string)
// ---------------------------------

// Allowlist of tags Quill can produce + safe formatting tags
const HTML_ALLOWED_TAGS = new Set([
  'p',
  'br',
  'hr',
  'span',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'del',
  'ins',
  'mark',
  'sub',
  'sup',
  'ul',
  'ol',
  'li',
  'blockquote',
  'pre',
  'code',
  'a',
  'img',
  'div',
  'section',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
])

// Patterns that are dangerous regardless of tag allowlist
const DANGEROUS_HTML_PATTERNS = [
  /\bon\w+\s*=/i, // inline event handlers (onclick, onload, etc.)
  /javascript\s*:/i, // javascript: URLs
  /vbscript\s*:/i, // vbscript: URLs
  /data\s*:[^,]*;base64/i, // data: URIs with base64 (in href/src context)
]

function isFullHtmlDocument(html: string): boolean {
  const documentStart = html.search(/<!doctype html|<html\b/i)
  const source = documentStart > 0 ? html.slice(documentStart) : html

  return /<!doctype html|<html\b|<body\b/i.test(source)
}

function validateHtmlTags(html: string): boolean {
  if (isFullHtmlDocument(html)) {
    return true
  }

  const tagPattern = /<\/?([a-z][a-z0-9]*)\b[^>]*>/gi
  let match
  while ((match = tagPattern.exec(html)) !== null) {
    if (!HTML_ALLOWED_TAGS.has(match[1].toLowerCase())) {
      return false
    }
  }
  return true
}

function hasBlockedHtmlContent(html: string): boolean {
  if (isFullHtmlDocument(html)) {
    return false
  }

  return DANGEROUS_HTML_PATTERNS.some((pattern) => pattern.test(html))
}

export const HtmlBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('html'),
    html: z
      .string()
      .refine(
        (html) => validateHtmlTags(html),
        'HTML contains disallowed tags. Only safe formatting tags are permitted.',
      )
      .refine(
        (html) => !hasBlockedHtmlContent(html),
        'HTML contains blocked content (event handlers, javascript:, vbscript:, or data: URLs)',
      ),
    /**
     * When present, the block renders a GuidedExplanationRunner (trusted
     * engine) instead of static HTML. Gemini sends this as structured JSON
     * — the scripts are ours, Gemini only sends parameters.
     */
    guidedExplanation: GuidedExplanationV1Schema.optional(),
  })
  .strict()

// ---------------------------------
// Zod: Media Block (reference to a single media item)
// ---------------------------------
export const MediaBlockSchema = z
  .object({
    id: z.string().min(1),
    type: z.literal('media'),
    mediaId: z.string().min(1),
  })
  .strict()

// ---------------------------------
// Zod: Content union (exported for admin components)
// ---------------------------------
export const ContentBlockSchema = z.discriminatedUnion('type', [
  RichTextBlockSchema,
  QuestionSelectBlockSchema,
  QuestionFreeResponseBlockSchema,
  LatexBlockSchema,
  QuestionTableBlockSchema,
  QuestionMatchingBlockSchema,
  QuestionEquationBlockSchema,
  QuestionAlgebraBlockSchema,
  QuestionProofBlockSchema,
  SvgBlockSchema,
  QuestionGeometryBlockSchema,
  QuestionAxisBlockSchema,
  QuestionMultiAxisBlockSchema,
  HtmlBlockSchema,
  MediaBlockSchema,
])

export type ContentBlock = z.infer<typeof ContentBlockSchema>

export type QuestionTableBlock = z.infer<typeof QuestionTableBlockSchema>

export const ContentSchema = z
  .object({
    blocks: z.array(ContentBlockSchema).min(1),
  })
  .strict()

export type ExerciseContent = z.infer<typeof ContentSchema>
