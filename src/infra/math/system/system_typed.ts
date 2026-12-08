/**
 * What the student types at the higher independence levels while the pair is
 * reduced or a value goes back: the blank of the next line ("complete") or the
 * whole next line ("write"), checked by value. Also the hint for where the
 * student is. The one-unknown part uses the equation engine's typed checks.
 */
import { HOLE, hole, type Hole } from '@/infra/math/algebra/algebra_hole'
import {
  EquationParseError,
  parseEquation,
  parseExpression,
} from '@/infra/math/equation/equation_parse'
import { hintFor, type HintKind } from '@/infra/math/equation/equation_typed'
import { num, type Equation, type Expr } from '@/infra/math/equation/equation_types'
import { sameEquation, sameValue } from './system_linear'
import {
  backTarget,
  isolatedValue,
  knownValue,
  moveLine,
  otherIndex,
  substituteIn,
  systemStage,
  type PairMove,
} from './system_moves'
import { systemLineLatex } from './system_options'
import { activeEquation, correctSystemMoves, isPairMove } from './system_solver'
import type { SystemMethod, SystemState } from './system_types'

function readable<T>(read: () => T): T | null {
  try {
    return read()
  } catch (error) {
    if (error instanceof EquationParseError) return null
    throw error
  }
}

/** The correct move whose next line was typed (sides by value, either way round), null, or 'unreadable'. */
export function typedSystemMove(
  typed: string,
  state: SystemState,
  method: SystemMethod,
): PairMove | 'unreadable' | null {
  const line = readable(() => parseEquation(typed, 'xy'))
  if (!line) return 'unreadable'
  const moves = correctSystemMoves(state, method).filter(isPairMove)
  return (
    moves.find((move) => {
      const expected = moveLine(state, move)
      return !!expected && sameEquation(expected, line)
    }) ?? null
  )
}

/** A blank that shows its brackets: x − (□) = 2, 3(□). */
const BRACKETED_HOLE: Expr = { type: 'sum', terms: [HOLE] }

const lineWithHole = (eq: Equation, filler: Expr): Hole => hole(systemLineLatex(eq), filler)

/**
 * The next line with a blank for the "complete" level: the isolated side, the
 * expression put in, the multiplied or combined left side, or the value put back.
 */
export function systemHole(state: SystemState, move: PairMove): Hole | null {
  const line = moveLine(state, move)
  if (!line) return null
  switch (move.kind) {
    case 'isolate':
      return lineWithHole({ left: line.left, right: HOLE }, line.right)
    case 'scale':
    case 'combine':
      return lineWithHole({ left: HOLE, right: line.right }, line.left)
    case 'substitute': {
      const isolated = isolatedValue(state.pair[move.from])!
      const target = state.pair[otherIndex(move.from)]
      return lineWithHole(substituteIn(target, isolated.letter, BRACKETED_HOLE), isolated.value)
    }
    case 'back': {
      const known = knownValue(state)!
      const target = backTarget(state, move.into)
      return lineWithHole(substituteIn(target, known.letter, HOLE), num(known.value))
    }
  }
}

/** Whether the typed blank has the value that belongs there; null when it cannot be read. */
export function fillsSystemHole(typed: string, blank: Hole): boolean | null {
  const expr = readable(() => parseExpression(typed, 'xy'))
  return expr && sameValue(expr, blank.filler)
}

/** The move to try, or for the one-unknown part the equation engine's hint. */
export type SystemHint = { kind: 'move'; move: PairMove } | { kind: 'equation'; hint: HintKind }

export function systemHint(state: SystemState, method: SystemMethod): SystemHint | null {
  if (systemStage(state) === 'single') {
    const hint = hintFor(activeEquation(state)!)
    return hint && { kind: 'equation', hint }
  }
  const [move] = correctSystemMoves(state, method).filter(isPairMove)
  return move ? { kind: 'move', move } : null
}
