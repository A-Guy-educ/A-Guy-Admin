/**
 * Shared Exercise Content Types
 *
 * These types are used by both:
 * - Server: Collection config and validation
 * - Client: Admin UI components
 */

import type { AxisSpecV1 } from '@/infra/contracts/graphics/axis.v1'
import type { NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import type { GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'
import type { AlgebraTechnique } from '@/infra/math/algebra/algebra_types'
import type { FillBlank } from '@/infra/math/blanks/blanks_match'
import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'
import type { NumberLineAnswer } from '@/infra/math/numberline/numberline'
import type { MarkPointsAnswer } from '@/infra/math/points/points_marking'
import type { SystemMethod } from '@/infra/math/system/system_types'

// ---------------------------------
// Inline Rich Text (used inside question blocks - NO id)
// ---------------------------------
export interface InlineRichText {
  type: 'rich_text'
  format: 'md-math-v1'
  value: string
  mediaIds: string[]
}

// ---------------------------------
// Rich Text Block (stand-alone - HAS id)
// ---------------------------------
export interface RichTextBlock {
  id: string
  type: 'rich_text'
  format: 'md-math-v1'
  value: string
  mediaIds: string[]
}

// ---------------------------------
// Answer Types
// ---------------------------------
export interface TrueFalseAnswer {
  correctOptionId?: string
}

export interface McqOption {
  id: string
  content: InlineRichText
}

export interface McqAnswer {
  multiSelect: boolean
  options: McqOption[]
  correctOptionIds: string[]
}

export type { FillBlank }

export interface FreeResponseAnswer {
  /** An open answer's accepted answers. With blanks: each blank's first answer, in order. */
  acceptedAnswers: string[]
  /** Fill-in mode: the student fills each ___ of the prompt; one entry per ___. */
  blanks?: FillBlank[]
}

// ---------------------------------
// Graph Layout Type (shared by geometry, axis, and attachment)
// ---------------------------------
export type GraphLayout = 'textAbove' | 'textBelow' | 'textLeft' | 'textRight'

// ---------------------------------
// Question Attachment
// ---------------------------------
// Optional sketch attached to a question so it renders side-by-side with an
// SVG / geometry / axis diagram. Purely visual — the parent question still
// owns prompt + answer + grading. Shapes mirror the standalone `svg`,
// `question_geometry`, and `question_axis` blocks so Web can reuse existing
// renderers.
export interface SvgAttachmentContent {
  value: string
  altText?: string
  caption?: InlineRichText
}

export type QuestionAttachment =
  | {
      kind: 'svg'
      layout: GraphLayout
      svg: SvgAttachmentContent
      displaySize?: 'xsmall' | 'small' | 'medium' | 'large' | 'full'
    }
  | {
      kind: 'geometry'
      layout: GraphLayout
      geometry: GeometrySpecV1
      displaySize?: 'xsmall' | 'small' | 'medium' | 'large' | 'full'
    }
  | {
      kind: 'axis'
      layout: GraphLayout
      axis: AxisSpecV1
      displaySize?: 'xsmall' | 'small' | 'medium' | 'large' | 'full'
    }

// ---------------------------------
// Question Select Block (True/False)
// ---------------------------------
export interface QuestionSelectTrueFalseBlock {
  id: string
  type: 'question_select'
  variant: 'true_false'
  selectionMode: 'single'
  prompt: InlineRichText
  options: ReadonlyArray<{
    id: 'true' | 'false'
    value: boolean
    label: InlineRichText
  }>
  answer: TrueFalseAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
  attachment?: QuestionAttachment
}

// ---------------------------------
// Question Select Block (MCQ)
// ---------------------------------
export interface QuestionSelectMcqBlock {
  id: string
  type: 'question_select'
  variant: 'mcq'
  selectionMode: 'single' | 'multiple'
  prompt: InlineRichText
  answer: McqAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
  attachment?: QuestionAttachment
}

// ---------------------------------
// Question Free Response Block
// ---------------------------------
export interface QuestionFreeResponseBlock {
  id: string
  type: 'question_free_response'
  prompt: InlineRichText
  answer: FreeResponseAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
  attachment?: QuestionAttachment
}

// ---------------------------------
// Table Block (used inside QuestionTableBlock)
// ---------------------------------
export interface TableBlock {
  solutionFill: boolean
  headers: string[]
  rowsData: string[][]
  answers: Record<string, string> | undefined
  showBorders: boolean
  showHeader: boolean
  columnAlignment?: ('left' | 'center' | 'right')[]
}

// ---------------------------------
// Question Table Block
// ---------------------------------
export interface QuestionTableBlock {
  id: string
  type: 'question_table'
  prompt: InlineRichText
  table: TableBlock
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
  attachment?: QuestionAttachment
}

// ---------------------------------
// Latex Block
// ---------------------------------
export interface LatexBlock {
  id: string
  type: 'latex'
  latex: string
  renderMode?: 'block' | 'inline'
}

// ---------------------------------
// Matching Option (single item in left or right column)
// ---------------------------------
export interface MatchingOption {
  id: string
  content: InlineRichText
}

// ---------------------------------
// Matching Pair (answer key - which left matches which right)
// ---------------------------------
export interface MatchingPair {
  optionId: string // ID from left column
  matchId: string // ID from right column that matches
}

// ---------------------------------
// Question Matching Block
// ---------------------------------
export interface QuestionMatchingBlock {
  id: string
  type: 'question_matching'
  prompt: InlineRichText
  leftColumn: MatchingOption[] // Items to match from
  rightColumn: MatchingOption[] // Items to match to
  correctPairs: MatchingPair[] // Answer key
  shuffleRightColumn?: boolean // UI can shuffle for display
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
  attachment?: QuestionAttachment
}

// ---------------------------------
// Question Equation Block
// ---------------------------------
// All math strings are LaTeX without $ delimiters.
export interface EquationSides {
  left: string
  right: string
}

export interface EquationOption {
  id: string
  label: string // Operation applied to both sides, e.g. "-3" or "+x"
}

export interface EquationStep {
  id: string
  options: EquationOption[]
  correctOptionId: string
  result: EquationSides // The equation after the correct option
}

/** Legacy dynamic input: integer coefficients of `a·x + b = c·x + d`. */
export interface LinearEquation {
  a: number
  b: number
  c: number
  d: number
}

/**
 * `steps` (default): the author writes every step's options and result.
 * `dynamic`: the author types the equation (`source`, LaTeX or plain text);
 * options are generated after every choice until x is isolated. `equation`
 * mirrors `source` and `steps` is unused. Older dynamic blocks have `linear`
 * instead of `source`.
 * `system`: two linear equations in x and y (`source` and `secondSource`),
 * solved by substitution or elimination, then one unknown at a time as in
 * dynamic mode. `equation` mirrors the first equation.
 */
export type EquationMode = 'steps' | 'dynamic' | 'system'

export interface QuestionEquationBlock {
  id: string
  type: 'question_equation'
  prompt: InlineRichText
  mode?: EquationMode
  equation: EquationSides
  steps: EquationStep[]
  source?: string
  linear?: LinearEquation
  /** System mode: the second equation. */
  secondSource?: string
  /** System mode: the method to use; without one the student picks. */
  systemMethod?: SystemMethod
  /** Dynamic and system modes: the level a student with no saved level starts at (1–4, default 1). */
  startLevel?: IndependenceLevel
  /** Dynamic and system modes: options offered per step at levels 1–3 (default 3). */
  optionCount?: 2 | 3
  /** Dynamic and system modes: move the student up or down a level automatically (default on). */
  autoLevel?: boolean
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
}

// ---------------------------------
// Question Algebra Block
// ---------------------------------
/**
 * Practice one algebraic technique on a typed expression (`source`, LaTeX or
 * plain text): open brackets, take out a common factor, or reduce a fraction.
 * The student picks each next line among a correct one and typical mistakes.
 */
export interface QuestionAlgebraBlock {
  id: string
  type: 'question_algebra'
  prompt: InlineRichText
  technique: AlgebraTechnique
  source: string
  /** The level a student with no saved level starts at (1 choose, 2 complete, 3 write). */
  startLevel?: 1 | 2 | 3
  /** Options offered per step at level 1 (default 3). */
  optionCount?: 2 | 3
  /** Move the student up or down a level automatically (default on). */
  autoLevel?: boolean
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
}

// ---------------------------------
// Question Proof Block
// ---------------------------------
// Keys are "rowIdx-colIdx". A blank cell ('') with an options entry is a
// dropdown; its answer is the text of the correct option.
export interface ProofTable {
  headers: string[] // [claim, reason]
  rowsData: string[][] // [claim, reason] per row
  answers: Record<string, string>
  options: Record<string, string[]> // 2–3 choices per blank
}

export interface QuestionProofBlock {
  id: string
  type: 'question_proof'
  prompt: InlineRichText
  given?: InlineRichText
  table: ProofTable
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
  showNotebook?: boolean
  attachment?: QuestionAttachment
}

// ---------------------------------
// SVG Hotspot (clickable region within an SVG)
// ---------------------------------
export interface SvgHotspot {
  id: string
  selector: string // CSS selector or element ID to match in SVG DOM
  label?: string // Accessible label for the hotspot
}

// ---------------------------------
// SVG Block (raw SVG markup)
// ---------------------------------
export interface SvgBlock {
  id: string
  type: 'svg'
  value: string // Raw SVG markup
  altText?: string // Accessibility description
  caption?: InlineRichText
  interactive?: boolean // If true, hotspots are clickable
  hotspots?: SvgHotspot[] // Clickable regions (only when interactive=true)
  correctHotspotIds?: string[] // Answer key: which hotspot IDs are correct
  displaySize?: 'xsmall' | 'small' | 'medium' | 'large' | 'full'
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
}

// ---------------------------------
// Generic Question Answer (used by Geometry + Axis)
// ---------------------------------
export type QuestionAnswer =
  | { kind: 'numeric'; value: number; tolerance?: number }
  | { kind: 'mcq'; options: McqOption[]; correctOptionIds: string[] }
  | { kind: 'free_response'; acceptedAnswers: string[] }
  | { kind: 'point'; x: number; y: number; tolerance?: number }
  | { kind: 'function'; acceptedExpressions: string[] }

// ---------------------------------
// Question Geometry Block
// ---------------------------------
export interface QuestionGeometryBlock {
  id: string
  type: 'question_geometry'
  prompt: InlineRichText
  layout?: GraphLayout
  geometry: GeometrySpecV1
  displaySize?: 'xsmall' | 'small' | 'medium' | 'large' | 'full'
  answer?: QuestionAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
}

/** A geometry drawing with goals: the student proves them, so it is a question, not a picture. */
export function isGeometryProof(block: { type: string }): block is QuestionGeometryBlock {
  const goals = (block as { geometry?: { proof?: { goals?: unknown } } }).geometry?.proof?.goals
  return block.type === 'question_geometry' && Array.isArray(goals) && goals.length > 0
}

// ---------------------------------
// Question Axis Block
// ---------------------------------
export interface QuestionAxisBlock {
  id: string
  type: 'question_axis'
  prompt: InlineRichText
  layout?: GraphLayout
  /** A coordinate plane, or a number line (`kind: 'numberLine'`). */
  axis: AxisSpecV1 | NumberLineSpecV1
  displaySize?: 'xsmall' | 'small' | 'medium' | 'large' | 'full'
  /**
   * With `kind: 'points'` the student marks points on the plane; with
   * `kind: 'numberLine'` they fill in boxes and place numbers on the line.
   */
  answer?: QuestionAnswer | MarkPointsAnswer | NumberLineAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
}

/** An axis block drawing a coordinate plane (what parsers and importers create). */
export type PlaneAxisBlock = QuestionAxisBlock & { axis: AxisSpecV1 }

// ---------------------------------
// Multi-Axis Graph Item (single graph within multi-axis block)
// ---------------------------------
export interface MultiAxisGraphItem {
  id: string
  label: string
  axis: AxisSpecV1
  order: number
}

// ---------------------------------
// Question Multi-Axis Block (multiple graphs in one block)
// ---------------------------------
export interface QuestionMultiAxisBlock {
  id: string
  type: 'question_multi_axis'
  prompt?: InlineRichText
  textPosition: 'above' | 'below'
  columnsPerRow?: 1 | 2 | 4
  graphs: MultiAxisGraphItem[]
}

// ---------------------------------
// HTML Block (WYSIWYG rich content + optional guided explanation)
// ---------------------------------
export interface HtmlBlock {
  id: string
  type: 'html'
  html: string
  /** When present, the block renders a guided explanation runner instead of static HTML. */
  guidedExplanation?: import('@/infra/contracts/guided-explanation/v1').GuidedExplanationV1
}

// ---------------------------------
// Media Block (reference to a single media item)
// ---------------------------------
export interface MediaBlock {
  id: string
  type: 'media'
  mediaId: string
}

// ---------------------------------
// Union Type
// ---------------------------------
export type ContentBlock =
  | RichTextBlock
  | QuestionSelectTrueFalseBlock
  | QuestionSelectMcqBlock
  | QuestionFreeResponseBlock
  | QuestionTableBlock
  | LatexBlock
  | QuestionMatchingBlock
  | QuestionEquationBlock
  | QuestionAlgebraBlock
  | QuestionProofBlock
  | SvgBlock
  | QuestionGeometryBlock
  | QuestionAxisBlock
  | QuestionMultiAxisBlock
  | HtmlBlock
  | MediaBlock

// ---------------------------------
// Content Container
// ---------------------------------
export interface ContentData {
  blocks: ContentBlock[]
}

// ---------------------------------
// ID Generator (browser and server compatible)
// ---------------------------------
export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return 'b-' + Math.random().toString(36).substring(2, 9)
}
