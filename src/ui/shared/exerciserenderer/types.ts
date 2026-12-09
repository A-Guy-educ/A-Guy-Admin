/**
 * Type definitions for Exercise Renderer
 *
 * Supports block-based structure with multiple question blocks
 */

import type {
  EquationStep,
  FillBlank,
  LatexBlock,
  QuestionAlgebraBlock,
  QuestionAxisBlock,
  QuestionEquationBlock,
  QuestionProofBlock,
  QuestionMatchingBlock,
  SvgBlock,
  MatchingOption,
  MatchingPair,
  SvgHotspot,
  MediaBlock,
} from '@/server/payload/collections/Exercises/types'
import type { EquationOperation } from '@/infra/math/equation/equation_types'
import type { AxisSpecV1 } from '@/infra/contracts/graphics/axis.v1'
import type { NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import type { NumberLineAnswer } from '@/infra/math/numberline/numberline'
import type { MarkPointsAnswer, PlanePoint } from '@/infra/math/points/points_marking'
import type { SystemMethod, SystemMove } from '@/infra/math/system/system_types'

export type {
  EquationStep,
  FillBlank,
  LatexBlock,
  QuestionAlgebraBlock,
  QuestionAxisBlock,
  QuestionEquationBlock,
  QuestionProofBlock,
  QuestionMatchingBlock,
  SvgBlock,
  MatchingOption,
  MatchingPair,
  SvgHotspot,
  MediaBlock,
}

export type PreviewMode = 'student' | 'debug'

export type UserAnswer =
  | { type: 'mcq'; selectedIds: string[] }
  | { type: 'true_false'; value: boolean | null }
  | { type: 'free_response'; value: string }
  // Fill-in questions record what is in each blank, in order.
  | { type: 'blanks'; values: string[] }
  | { type: 'table'; cellValues: Record<string, string> }
  | { type: 'matching'; connections: Array<{ leftId: string; rightId: string }> }
  // Dynamic mode records each chosen operation; completedSteps counts them.
  | { type: 'equation'; completedSteps: number; operations?: EquationOperation[] }
  // Algebra techniques record the key of each correct line chosen.
  | { type: 'algebra'; steps: string[] }
  // Marked points, one slot per target point; null where nothing is marked yet.
  | { type: 'points'; points: Array<PlanePoint | null> }
  // A number line: what is in each box (in line order) and where each number was placed.
  | { type: 'numberLine'; values: string[]; marks: Array<number | null> }
  // Systems of equations record the method (when the student picks it) and every move.
  | { type: 'system'; method: SystemMethod | null; moves: SystemMove[] }
  | { type: 'svg'; selectedHotspotIds: string[] }

export interface TableCellResult {
  key: string
  isCorrect: boolean
}

export interface CheckResult {
  isCorrect: boolean
  message?: string
}

/**
 * Inline rich text (no id) - used within question blocks
 */
export interface InlineRichText {
  type: 'rich_text'
  format: 'md-math-v1'
  value: string
  mediaIds?: string[]
}

/**
 * Stream rich text block (has id)
 */
export interface RichTextBlock {
  id: string
  type: 'rich_text'
  format: 'md-math-v1'
  value: string
  mediaIds?: string[]
}

/**
 * Answer types for different question blocks
 */
export interface TrueFalseOption {
  id: 'true' | 'false'
  value: boolean
  label: InlineRichText
}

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

export interface FreeResponseAnswer {
  acceptedAnswers: string[]
  blanks?: FillBlank[]
}

/**
 * Table block data - used inside QuestionTableBlock
 */
export interface TableBlock {
  solutionFill: boolean
  headers: string[]
  rowsData: string[][]
  answers: Record<string, string> | undefined
  showBorders: boolean
  showHeader: boolean
  columnAlignment?: ('left' | 'center' | 'right')[]
}

/**
 * Question block types
 */
// True/False variant
export interface QuestionSelectTrueFalseBlock {
  id: string
  type: 'question_select'
  variant: 'true_false'
  selectionMode: 'single'
  prompt: InlineRichText
  options?: [
    { id: 'true'; value: true; label: InlineRichText },
    { id: 'false'; value: false; label: InlineRichText },
  ]
  answer: TrueFalseAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
}

// MCQ variant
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
}

export type QuestionSelectBlock = QuestionSelectTrueFalseBlock | QuestionSelectMcqBlock

export interface QuestionFreeResponseBlock {
  id: string
  type: 'question_free_response'
  prompt: InlineRichText
  answer: FreeResponseAnswer
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
}

export interface QuestionTableBlock {
  id: string
  type: 'question_table'
  prompt: InlineRichText
  table: TableBlock
  hint?: InlineRichText
  solution?: InlineRichText
  fullSolution?: InlineRichText
}

export type QuestionBlock =
  | QuestionSelectBlock
  | QuestionFreeResponseBlock
  | QuestionTableBlock
  | QuestionMatchingBlock
  | QuestionEquationBlock
  | QuestionAlgebraBlock
  | QuestionProofBlock
  | MarkPointsBlock
  | NumberLineBlock

/** An axis question the student answers by marking points; other axis blocks only draw. */
export type MarkPointsBlock = QuestionAxisBlock & { axis: AxisSpecV1; answer: MarkPointsAnswer }

/** An axis question on a number line: boxes to fill in and numbers to place. */
export type NumberLineBlock = QuestionAxisBlock & {
  axis: NumberLineSpecV1
  answer: NumberLineAnswer
}

export function isMarkPointsBlock(block: { type: string }): block is MarkPointsBlock {
  const answer = (block as { answer?: { kind?: unknown } }).answer
  return block.type === 'question_axis' && answer?.kind === 'points'
}

export function isNumberLineBlock(block: { type: string }): block is NumberLineBlock {
  const { axis, answer } = block as { axis?: { kind?: unknown }; answer?: { kind?: unknown } }
  return (
    block.type === 'question_axis' && axis?.kind === 'numberLine' && answer?.kind === 'numberLine'
  )
}

/** An axis block the student answers, rather than a picture. */
export const isAxisQuestion = (block: { type: string }): boolean =>
  isMarkPointsBlock(block) || isNumberLineBlock(block)

export interface HtmlBlock {
  id: string
  type: 'html'
  html: string
}

export type ContentBlock =
  | RichTextBlock
  | LatexBlock
  | HtmlBlock
  | QuestionBlock
  | SvgBlock
  | MediaBlock

/**
 * Help system state per question
 */
export interface HelpUsageState {
  hintShown: boolean
  guidingUsed: boolean
  solutionUnlocked: boolean
}

/**
 * Content structure - block-based with questions
 */
export interface ExerciseContentData {
  blocks: ContentBlock[]
}

/**
 * Props for the new block-based exercise renderer
 */
export interface ExerciseRendererProps {
  content: ExerciseContentData
  mode?: PreviewMode
  showCheckAnswer?: boolean
  className?: string
  /** Pre-resolved media objects keyed by ID, for rendering mediaIds in blocks */
  mediaMap?: Record<string, import('@/payload-types').Media>
  /** Exercise number to display in the bubble (defaults to 1) */
  exerciseNumber?: number
  /** Whether to show the exercise number bubble (defaults to false — enable when multiple exercises share a page) */
  showExerciseNumber?: boolean
  /** Lesson ID for analytics and help system */
  lessonId?: string
  /** Exercise ID for analytics and help system */
  exerciseId?: string
  /** Callback when check results change, reporting aggregate correctness */
  onResultsChange?: (results: {
    totalQuestions: number
    checkedCount: number
    correctCount: number
  }) => void
  /**
   * When true (default), `type: 'latex'` blocks are skipped during render.
   * LaTeX blocks remain in stored exercise content as a source-of-truth
   * reference — the script converter inserts parsed structured blocks
   * alongside them — but students should never see the raw LaTeX. Pass
   * `false` only from admin/preview contexts that explicitly want the raw
   * LaTeX visible.
   */
  hideLatexBlocks?: boolean
}
