/**
 * Applying a move to a system: rewriting an equation of the pair, reducing
 * the pair to one equation in one unknown, the equation engine's steps on that
 * equation, and putting the value found back into the pair.
 */
import {
  div,
  frac,
  isOne,
  isZero,
  neg,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import { applyToState, stateSolutions } from '@/infra/math/equation/equation_solver'
import { sideFrom, termsOf } from '@/infra/math/equation/equation_terms'
import { num, type Equation, type Expr, type Letter } from '@/infra/math/equation/equation_types'
import {
  asUnknown,
  equationHas,
  hasLetter,
  isConstant,
  letterExpr,
  letterOf,
  linearOf,
  linearSide,
  lettersIn,
  otherLetter,
  plusLinear,
  replaceLetter,
  scaleLinear,
  sideOfParts,
  standardOf,
} from './system_linear'
import {
  LETTERS,
  type Pair,
  type PairIndex,
  type SingleEquation,
  type SystemMove,
  type SystemStage,
  type SystemState,
} from './system_types'

export type PairMove = Exclude<SystemMove, { kind: 'step' }>

export const startSystem = (equations: Pair): SystemState => ({
  original: equations,
  pair: equations,
  single: null,
  found: {},
})

export const otherIndex = (index: PairIndex): PairIndex => (index === 0 ? 1 : 0)

export function systemStage(state: SystemState): SystemStage {
  const known = LETTERS.filter((letter) => state.found[letter] !== undefined)
  if (known.length === 2) return 'done'
  // A solved one-unknown equation stays in the state (its last line is shown) once its letter is found.
  if (state.single && state.found[state.single.letter] === undefined) return 'single'
  return known.length ? 'back' : 'reduce'
}

/** The letter an equation gives the value of (`y = 2x − 1` gives y) and that value, or null. */
export function isolatedValue(eq: Equation): { letter: Letter; value: Expr } | null {
  const sides: Array<[Expr, Expr]> = [
    [eq.left, eq.right],
    [eq.right, eq.left],
  ]
  for (const [side, other] of sides) {
    if (side.type === 'var' && !hasLetter(other, letterOf(side))) {
      return { letter: letterOf(side), value: other }
    }
  }
  return null
}

/**
 * The equation as letter = …, the other letter's term first, then the number:
 * 2x + y = 7 → y = −2x + 7. Null when the letter is missing or already alone.
 */
export function isolate(eq: Equation, letter: Letter): Equation | null {
  const s = standardOf(eq)
  if (!s || isZero(s[letter]) || isolatedValue(eq)?.letter === letter) return null
  const other = otherLetter(letter)
  return {
    left: letterExpr(letter),
    right: sideOfParts([
      [div(neg(s[other]), s[letter]), other],
      [div(s.c, s[letter]), null],
    ]),
  }
}

/** In brackets unless a lone letter, number or sum, so it multiplies as a whole: 3(2x). */
const asFactor = (e: Expr): Expr =>
  e.type === 'var' || e.type === 'num' || e.type === 'sum' ? e : { type: 'sum', terms: [e] }

/** The letter replaced everywhere by the expression: x − y = 2, y = −2x + 7 → x − (−2x + 7) = 2. */
export const substituteIn = (eq: Equation, letter: Letter, by: Expr): Equation => ({
  left: replaceLetter(eq.left, letter, asFactor(by)),
  right: replaceLetter(eq.right, letter, asFactor(by)),
})

/** Every term times k, each written out as a·x + b·y + c; null when a term is not linear. */
function scaleSide(side: Expr, k: Fraction): Expr | null {
  const parts = termsOf(side).map(linearOf)
  if (parts.some((part) => !part)) return null
  return sideFrom(parts.flatMap((part) => termsOf(linearSide(scaleLinear(part!, k)))))
}

/** Both sides times k: 2x + 3y = 12 · 2 → 4x + 6y = 24. */
export function scaleEquation(eq: Equation, k: Fraction): Equation | null {
  if (isZero(k) || isOne(k)) return null
  const [left, right] = [scaleSide(eq.left, k), scaleSide(eq.right, k)]
  return left && right && { left, right }
}

/** Equation `first` plus or minus the other, as a·x + b·y = c: 4x + 6y = 24 − (4x − y = 10) → 7y = 14. */
export function combinedLine(pair: Pair, first: PairIndex, sign: 1 | -1): Equation | null {
  const [p, q] = [standardOf(pair[first]), standardOf(pair[otherIndex(first)])]
  if (!p || !q) return null
  const sum = plusLinear(p, scaleLinear(q, frac(sign)))
  return { left: linearSide({ ...sum, c: frac(0) }), right: num(sum.c) }
}

/** The equation a value goes back into: isolated if it was, otherwise as the author wrote it. */
export const backTarget = (state: SystemState, into: PairIndex): Equation =>
  isolatedValue(state.pair[into]) ? state.pair[into] : state.original[into]

/** The value found so far, when exactly one is. */
export function knownValue(state: SystemState): { letter: Letter; value: Fraction } | null {
  const known = LETTERS.filter((letter) => state.found[letter] !== undefined)
  return known.length === 1 ? { letter: known[0], value: state.found[known[0]]! } : null
}

/**
 * What a move writes: the rewritten equation of the pair, or the equation in
 * one unknown it leads to (letters still marked). Null when it does not apply.
 */
export function moveLine(state: SystemState, move: PairMove): Equation | null {
  switch (move.kind) {
    case 'isolate':
      return isolate(state.pair[move.index], move.letter)
    case 'substitute': {
      const isolated = isolatedValue(state.pair[move.from])
      const target = state.pair[otherIndex(move.from)]
      if (!isolated || !equationHas(target, isolated.letter)) return null
      return substituteIn(target, isolated.letter, isolated.value)
    }
    case 'scale':
      return scaleEquation(state.pair[move.index], move.value)
    case 'combine':
      return combinedLine(state.pair, move.first, move.sign)
    case 'back': {
      const known = knownValue(state)
      const target = backTarget(state, move.into)
      if (!known || !equationHas(target, known.letter)) return null
      return substituteIn(target, known.letter, num(known.value))
    }
  }
}

/** One equation in one unknown, or null unless exactly one letter is left and it does not cancel. */
export function toSingle(eq: Equation): SingleEquation | null {
  const letters = lettersIn(eq)
  const s = standardOf(eq)
  if (letters.length !== 1 || !s || isZero(s[letters[0]])) return null
  return { letter: letters[0], state: [asUnknown(eq)] }
}

/** Once the one-unknown equation reads letter = k, record k (its lines stay, solved). */
function settle(state: SystemState): SystemState {
  const values = state.single && stateSolutions(state.single.state)
  if (!state.single || !values?.length) return state
  return { ...state, found: { ...state.found, [state.single.letter]: values[0] } }
}

const withEquation = (pair: Pair, index: PairIndex, eq: Equation): Pair =>
  index === 0 ? [eq, pair[1]] : [pair[0], eq]

/** The next state, or null when the move does not apply here. */
export function applySystemMove(state: SystemState, move: SystemMove): SystemState | null {
  const stage = systemStage(state)
  if (move.kind === 'step') {
    if (stage !== 'single' || !state.single) return null
    const next = applyToState(state.single.state, move.op)
    return next && settle({ ...state, single: { ...state.single, state: next } })
  }
  if (stage !== (move.kind === 'back' ? 'back' : 'reduce')) return null
  const line = moveLine(state, move)
  if (!line) return null
  if (move.kind === 'isolate' || move.kind === 'scale') {
    return { ...state, pair: withEquation(state.pair, move.index, line) }
  }
  const single = toSingle(line)
  if (!single) return null
  if (move.kind !== 'substitute') return settle({ ...state, single })
  // x = 3 put into the other equation also tells x.
  const isolated = isolatedValue(state.pair[move.from])!
  const fixed = linearOf(isolated.value)
  const found =
    fixed && isConstant(fixed) ? { ...state.found, [isolated.letter]: fixed.c } : state.found
  return settle({ ...state, single, found })
}

/** The states after each saved move; stops at the first one that does not apply. */
export function replaySystem(start: SystemState, moves: readonly SystemMove[]): SystemState[] {
  const states: SystemState[] = []
  for (const move of moves) {
    const next = applySystemMove(states.at(-1) ?? start, move)
    if (!next) break
    states.push(next)
  }
  return states
}
