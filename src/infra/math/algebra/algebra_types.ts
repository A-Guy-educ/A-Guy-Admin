/**
 * Data model of the algebra techniques. The student rewrites an expression one
 * line at a time (open brackets, take out a common factor, reduce a fraction),
 * picking the next line among correct moves and typical mistakes.
 */
import type { Expr } from '@/infra/math/equation/equation_types'
import type { Hole } from './algebra_hole'

export type AlgebraTechnique = 'expand' | 'factor' | 'reduce' | 'order'

export const ALGEBRA_TECHNIQUES = ['expand', 'factor', 'reduce', 'order'] as const

/** Author- and AI-facing names. */
export const ALGEBRA_TECHNIQUE_NAMES: Record<AlgebraTechnique, string> = {
  expand: 'Open brackets',
  factor: 'Common factor',
  reduce: 'Reduce a fraction',
  order: 'Order of operations',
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
    // Order of operations: compute one operation.
    | 'evaluate'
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
  // Order of operations, by which rule was broken.
  | 'orderBrackets'
  | 'orderPowers'
  | 'orderMultiplyFirst'
  | 'orderLeftToRight'
  | 'orderOperator'
  | 'arithmetic'

export interface AlgebraMove {
  result: Expr
  label: MoveLabel
  /** The option's face when it is not the whole next line (order of operations: "4 × 2"). */
  display?: string
  /** The next line with a blank, for the "complete" level. */
  hole?: Hole
}

export interface AlgebraMistake {
  result: Expr
  reason: MistakeReason
  display?: string
}

/** One technique: its correct moves, its typical mistakes, and when it is finished. */
export interface AlgebraRule {
  moves(e: Expr): AlgebraMove[]
  mistakes(e: Expr): AlgebraMistake[]
  isDone(e: Expr): boolean
  /** Why the expression cannot be practiced with this technique, or null. */
  check(e: Expr): string | null
  /** Steps left when they can be counted directly instead of searched. */
  steps?(e: Expr): number
}
