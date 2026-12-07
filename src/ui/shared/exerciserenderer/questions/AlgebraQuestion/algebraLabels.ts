import type { AlgebraHint } from '@/infra/math/algebra/algebra_typed'
import type { AlgebraTechnique, MistakeReason, MoveLabel } from '@/infra/math/algebra/algebra_types'
import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'

const MOVE_KEYS: Record<MoveLabel['kind'], string> = {
  expand: 'algebraMoveExpand',
  collect: 'algebraMoveCollect',
  factor: 'algebraMoveFactor',
  factorNumerator: 'algebraMoveFactorNumerator',
  factorDenominator: 'algebraMoveFactorDenominator',
  cancel: 'algebraMoveCancel',
  evaluate: 'algebraMoveEvaluate',
  squareFormula: 'algebraMoveSquareFormula',
  conjugateFormula: 'algebraMoveConjugateFormula',
  differenceOfSquares: 'algebraMoveDifferenceOfSquares',
  perfectSquare: 'algebraMovePerfectSquare',
  trinomial: 'algebraMoveTrinomial',
}

export const NOTE_KEYS: Record<MistakeReason, string> = {
  multiplyEveryTerm: 'algebraNoteMultiplyEveryTerm',
  sign: 'algebraNoteSign',
  wholeFactor: 'algebraNoteWholeFactor',
  likeTerms: 'algebraNoteLikeTerms',
  divideEveryTerm: 'algebraNoteDivideEveryTerm',
  oneLeft: 'algebraNoteOneLeft',
  divide: 'algebraNoteDivide',
  cancelFactors: 'algebraNoteCancelFactors',
  cancelLeavesOne: 'algebraNoteCancelLeavesOne',
  cancelBoth: 'algebraNoteCancelBoth',
  middleTerm: 'algebraNoteMiddleTerm',
  differenceOfSquares: 'algebraNoteDifferenceOfSquares',
  perfectSquare: 'algebraNotePerfectSquare',
  trinomial: 'algebraNoteTrinomial',
  orderBrackets: 'algebraNoteOrderBrackets',
  orderPowers: 'algebraNoteOrderPowers',
  orderMultiplyFirst: 'algebraNoteOrderMultiplyFirst',
  orderLeftToRight: 'algebraNoteOrderLeftToRight',
  orderOperator: 'algebraNoteOrderOperator',
  arithmetic: 'algebraNoteArithmetic',
}

/** 1 choose the next step, 2 complete the blank in it, 3 write the whole line. */
export const ALGEBRA_LEVELS: Array<{ level: IndependenceLevel; key: string }> = [
  { level: 1, key: 'algebraLevel1' },
  { level: 2, key: 'algebraLevel2' },
  { level: 3, key: 'algebraLevel3' },
]

export const ORDER_HINT_KEYS: Record<Exclude<AlgebraHint['kind'], 'move'>, string> = {
  brackets: 'algebraHintBrackets',
  powers: 'algebraHintPowers',
  multiplyFirst: 'algebraHintMultiplyFirst',
  leftToRight: 'algebraHintLeftToRight',
}

/** What to do at each level; the order of operations asks for an operation, not a line. */
export function promptKey(level: IndependenceLevel, technique: AlgebraTechnique): string {
  const order = technique === 'order'
  if (level === 1) return order ? 'algebraPromptOrder' : 'algebraPrompt'
  if (level === 2) return order ? 'algebraCompleteOrder' : 'algebraComplete'
  return 'algebraWrite'
}

/** Caption for a move as markdown: its text, then the factor as math. */
export function moveCaption(label: MoveLabel, t: (key: string) => string): string {
  const text = t(MOVE_KEYS[label.kind])
  return label.factor ? `${text} $${label.factor}$` : text
}
