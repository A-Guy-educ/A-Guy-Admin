import type { MistakeReason, MoveLabel } from '@/infra/math/algebra/algebra_types'

const MOVE_KEYS: Record<MoveLabel['kind'], string> = {
  expand: 'algebraMoveExpand',
  collect: 'algebraMoveCollect',
  factor: 'algebraMoveFactor',
  factorNumerator: 'algebraMoveFactorNumerator',
  factorDenominator: 'algebraMoveFactorDenominator',
  cancel: 'algebraMoveCancel',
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
  arithmetic: 'algebraNoteArithmetic',
}

/** Caption for a move as markdown: its text, then the factor as math. */
export function moveCaption(label: MoveLabel, t: (key: string) => string): string {
  const text = t(MOVE_KEYS[label.kind])
  return label.factor ? `${text} $${label.factor}$` : text
}
