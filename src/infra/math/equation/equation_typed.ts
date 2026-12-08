/**
 * What the student types at the higher independence levels: a move (+3, −x,
 * ÷2), the sides of the next line (checked by value, so any equal form
 * passes), and a hint about which kind of move helps now.
 */
import { monomialOf } from '@/infra/math/algebra/algebra_terms'
import { equivalent } from '@/infra/math/algebra/algebra_value'
import { isZero, neg } from './equation_fraction'
import { EquationParseError, parseExpression, parseMove } from './equation_parse'
import { loneX, proposeOperations } from './equation_rules'
import { isHelpful } from './equation_solver'
import type { Equation, EquationOperation, Expr, Letter, Side } from './equation_types'

/** Why a typed move was not accepted, for the note shown to the student. */
export type OperationProblem = 'unreadable' | 'term' | 'byNumber' | 'zero'

const ADD_KINDS = ['add_number', 'add_x', 'add_x2'] as const

/** A typed move: +3, −x, +2x², ×2, ÷3, :2, ÷(1/2). `letter` names the unknown. */
export function parseOperation(
  source: string,
  letter: Letter = 'x',
): EquationOperation | OperationProblem {
  let move: ReturnType<typeof parseMove>
  try {
    move = parseMove(source, letter)
  } catch (error) {
    if (error instanceof EquationParseError) return 'unreadable'
    throw error
  }
  const m = monomialOf(move.term)
  if (!m || m.power > 2) return 'term'
  if (isZero(m.coef)) return 'zero'
  if (move.symbol === '*' || move.symbol === '/') {
    if (m.power !== 0) return 'byNumber'
    return { kind: move.symbol === '*' ? 'multiply' : 'divide', value: m.coef }
  }
  return { kind: ADD_KINDS[m.power], value: move.symbol === '-' ? neg(m.coef) : m.coef }
}

export const isOperationProblem = (
  result: EquationOperation | OperationProblem,
): result is OperationProblem => typeof result === 'string'

function parsedSide(source: string | undefined, letter: Letter): Expr | null {
  try {
    return parseExpression(source ?? '', letter)
  } catch (error) {
    if (error instanceof EquationParseError) return null
    throw error
  }
}

export interface TypedCheck {
  /** Sides whose value differs from the expected line (or could not be read). */
  wrong: Side[]
  unreadable: boolean
}

/** Compare the typed sides with the expected line by value; sides not typed are skipped. */
export function checkTypedSides(
  typed: Partial<Record<Side, string>>,
  expected: Equation,
  letter: Letter = 'x',
): TypedCheck {
  const sides = (['left', 'right'] as const).filter((side) => typed[side] !== undefined)
  const parsed = sides.map((side) => ({ side, expr: parsedSide(typed[side], letter) }))
  return {
    wrong: parsed
      .filter(({ side, expr }) => !expr || !equivalent(expr, expected[side]))
      .map(({ side }) => side),
    unreadable: parsed.some(({ expr }) => !expr),
  }
}

/** Which kind of move helps now, used to word the hint. */
export type HintKind =
  | 'constants'
  | 'variables'
  | 'coefficient'
  | 'commonFactor'
  | 'fractions'
  | 'collect'
  | 'brackets'
  | 'factor'
  | 'zeroProduct'
  | 'sqrt'

const HINT_BY_KIND: Record<EquationOperation['kind'], HintKind> = {
  add_number: 'constants',
  add_x: 'variables',
  add_x2: 'variables',
  multiply: 'fractions',
  divide: 'coefficient',
  collect: 'collect',
  expand: 'brackets',
  factor: 'factor',
  zero_product: 'zeroProduct',
  sqrt: 'sqrt',
}

/** The hint for the first helpful move, or null when the line is solved or stuck. */
export function hintFor(eq: Equation): HintKind | null {
  const move = proposeOperations(eq).find((op) => isHelpful(eq, op))
  if (!move) return null
  // ÷ helps two ways: x's coefficient (3x = 6) or a factor every term shares.
  if (move.kind === 'divide' && !loneX(eq)) return 'commonFactor'
  return HINT_BY_KIND[move.kind]
}
