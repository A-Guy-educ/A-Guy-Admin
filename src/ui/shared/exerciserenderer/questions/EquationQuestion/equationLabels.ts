import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'
import type { HintKind, OperationProblem } from '@/infra/math/equation/equation_typed'
import type { EquationOperation, Side, UnhelpfulReason } from '@/infra/math/equation/equation_types'

/** Text labels for moves that rewrite or split the line instead of changing both sides. */
export const REWRITE_LABEL_KEYS: Partial<Record<EquationOperation['kind'], string>> = {
  collect: 'equationOpCollect',
  expand: 'equationOpExpand',
  factor: 'equationOpFactor',
  zero_product: 'equationOpZeroProduct',
  sqrt: 'equationOpSqrt',
}

/** The rewrites and splits a student picks by name at level 4, where there are no options. */
export const NAMED_MOVES: EquationOperation[] = [
  { kind: 'expand' },
  { kind: 'collect' },
  { kind: 'factor' },
  { kind: 'zero_product' },
  { kind: 'sqrt' },
]

export const isSplit = (op: EquationOperation) => op.kind === 'zero_product' || op.kind === 'sqrt'

export const NOTE_KEYS: Record<UnhelpfulReason, string> = {
  variable: 'equationNoteVariable',
  number: 'equationNoteNumber',
  divide: 'equationNoteDivide',
  clear: 'equationNoteClear',
  brackets: 'equationNoteBrackets',
  fraction: 'equationNoteFraction',
}

export const HINT_KEYS: Record<HintKind, string> = {
  constants: 'equationHintConstants',
  variables: 'equationHintVariables',
  coefficient: 'equationHintCoefficient',
  commonFactor: 'equationHintCommonFactor',
  fractions: 'equationHintFractions',
  collect: 'equationHintCollect',
  brackets: 'equationHintBrackets',
  factor: 'equationHintFactor',
  zeroProduct: 'equationHintZeroProduct',
  sqrt: 'equationHintSqrt',
}

export const LEVEL_KEYS: Record<IndependenceLevel, string> = {
  1: 'equationLevel1',
  2: 'equationLevel2',
  3: 'equationLevel3',
  4: 'equationLevel4',
}

/** What to fill in at each level once a move is known. */
export const TYPE_PROMPT_KEYS: Record<IndependenceLevel, string> = {
  1: 'equationPrompt',
  2: 'equationTypeRight',
  3: 'equationTypeBoth',
  4: 'equationTypeAll',
}

export const OPERATION_PROBLEM_KEYS: Record<OperationProblem, string> = {
  unreadable: 'equationMoveUnreadable',
  term: 'equationMoveTerm',
  byNumber: 'equationMoveByNumber',
  zero: 'equationMoveZero',
}

/** The note for typed sides that do not match, by which sides are off. */
export function typedWrongKey(wrong: Side[]): string {
  if (wrong.length === 2) return 'equationTypedBoth'
  return wrong[0] === 'left' ? 'equationTypedLeft' : 'equationTypedRight'
}
