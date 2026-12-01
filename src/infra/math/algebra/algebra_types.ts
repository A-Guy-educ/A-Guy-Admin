/**
 * Data model of the algebra techniques. The student rewrites an expression one
 * line at a time (open brackets, take out a common factor, reduce a fraction),
 * picking the next line among correct moves and typical mistakes.
 */
import type { Expr } from '@/infra/math/equation/equation_types'

export type AlgebraTechnique = 'expand' | 'factor' | 'reduce'

export const ALGEBRA_TECHNIQUES = ['expand', 'factor', 'reduce'] as const

/** Author- and AI-facing names. */
export const ALGEBRA_TECHNIQUE_NAMES: Record<AlgebraTechnique, string> = {
  expand: 'Open brackets',
  factor: 'Common factor',
  reduce: 'Reduce a fraction',
}

/** What a correct move did, shown as the caption above the line it produced. */
export interface MoveLabel {
  kind:
    | 'expand'
    | 'collect'
    | 'factor'
    | 'factorNumerator'
    | 'factorDenominator'
    | 'cancel'
    // Short multiplication formulas, both ways.
    | 'squareFormula'
    | 'conjugateFormula'
    | QuadraticKind
  /** The factor taken out or cancelled, as LaTeX. */
  factor?: string
}

/** How a quadratic bracket splits into two linear ones. */
export type QuadraticKind = 'differenceOfSquares' | 'perfectSquare' | 'trinomial'

/** Why a wrong line is wrong, used to pick the note shown to the student. */
export type MistakeReason =
  | 'multiplyEveryTerm'
  | 'sign'
  | 'wholeFactor'
  | 'likeTerms'
  | 'divideEveryTerm'
  | 'oneLeft'
  | 'divide'
  | 'cancelFactors'
  | 'cancelLeavesOne'
  | 'cancelBoth'
  | 'middleTerm'
  | QuadraticKind
  | 'arithmetic'

export interface AlgebraMove {
  result: Expr
  label: MoveLabel
}

export interface AlgebraMistake {
  result: Expr
  reason: MistakeReason
}

/** One technique: its correct moves, its typical mistakes, and when it is finished. */
export interface AlgebraRule {
  moves(e: Expr): AlgebraMove[]
  mistakes(e: Expr): AlgebraMistake[]
  isDone(e: Expr): boolean
  /** Why the expression cannot be practiced with this technique, or null. */
  check(e: Expr): string | null
}
