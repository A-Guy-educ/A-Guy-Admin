/**
 * Typical wrong next lines for the system's own moves, each with the reason
 * shown to the student: a sign kept when moving a term, an expression put in
 * without brackets, one side multiplied, subtracting where adding cancels…
 * The one-unknown part uses the equation engine's mistakes.
 */
import { abs, div, frac, isOne, isZero, neg, sub } from '@/infra/math/equation/equation_fraction'
import { sideFrom, termsOf } from '@/infra/math/equation/equation_terms'
import { num, type Equation, type Expr, type Letter } from '@/infra/math/equation/equation_types'
import {
  equationHas,
  letterExpr,
  linearOf,
  linearSide,
  otherLetter,
  sameEquation,
  scaleLinear,
  sideOfParts,
  standardOf,
  type Linear,
} from './system_linear'
import {
  backTarget,
  combinedLine,
  isolatedValue,
  knownValue,
  moveLine,
  otherIndex,
  scaleEquation,
  substituteIn,
  systemStage,
  type PairMove,
} from './system_moves'
import { correctSystemMoves, isPairMove } from './system_solver'
import {
  PAIR_INDICES,
  type PairIndex,
  type SystemMethod,
  type SystemMistakeReason,
  type SystemState,
} from './system_types'

export interface SystemMistake {
  /** The wrong line, letters marked. */
  line: Equation
  reason: SystemMistakeReason
}

const mistake = (line: Equation | null, reason: SystemMistakeReason): SystemMistake[] =>
  line ? [{ line, reason }] : []

/** y = −2x + 7 from 2x + y = 7: the moved term keeping its sign, or the coefficient not divided out. */
function isolateMistakes(eq: Equation, move: Extract<PairMove, { kind: 'isolate' }>) {
  const s = standardOf(eq)
  if (!s) return []
  const { letter } = move
  const other = otherLetter(letter)
  const k = s[letter]
  const isolated = (parts: Parameters<typeof sideOfParts>[0]): Equation => ({
    left: letterExpr(letter),
    right: sideOfParts(parts),
  })
  return [
    ...mistake(
      isolated([
        [div(s[other], k), other],
        [div(s.c, k), null],
      ]),
      'sign',
    ),
    ...mistake(
      isolated([
        [neg(s[other]), other],
        [s.c, null],
      ]),
      isOne(neg(k)) ? 'sign' : 'divide',
    ),
  ]
}

/**
 * The expression put in without brackets: x − y = 2 with y = −2x + 7 →
 * x + 2x + 7 = 2, only its first term multiplied. Null when a term holding
 * the letter is not a plain multiple of it.
 */
function withoutBrackets(target: Equation, letter: Letter, value: Expr): Equation | null {
  if (value.type !== 'sum' || value.terms.length < 2) return null
  const [first, ...rest] = value.terms
  const firstLinear = linearOf(first)
  const spread = (side: Expr): Expr | null => {
    const out = termsOf(side).map((term): Expr[] | null => {
      const l = linearOf(term)
      if (!l || isZero(l[letter])) return [term]
      const plain = isZero(l[otherLetter(letter)]) && isZero(l.c)
      return plain && firstLinear
        ? [...termsOf(linearSide(scaleLinear(firstLinear, l[letter]))), ...rest]
        : null
    })
    return out.every(Boolean) ? sideFrom((out as Expr[][]).flat()) : null
  }
  const [left, right] = [spread(target.left), spread(target.right)]
  return left && right && { left, right }
}

function substituteMistakes(state: SystemState, from: PairIndex): SystemMistake[] {
  const isolated = isolatedValue(state.pair[from])
  if (!isolated) return []
  const target = state.pair[otherIndex(from)]
  return [
    ...mistake(withoutBrackets(target, isolated.letter, isolated.value), 'brackets'),
    ...mistake(substituteIn(state.pair[from], isolated.letter, isolated.value), 'sameEquation'),
  ]
}

/** 2x + 3y = 12 · 2 → 4x + 6y = 12 (one side), or 4x + 3y = 24 (one term). */
function scaleMistakes(eq: Equation, move: Extract<PairMove, { kind: 'scale' }>) {
  const scaled = scaleEquation(eq, move.value)
  if (!scaled) return []
  const [first, ...rest] = termsOf(eq.left)
  const firstScaled = scaleEquation({ left: first, right: num(frac(0)) }, move.value)
  return [
    ...mistake({ left: scaled.left, right: eq.right }, 'bothSides'),
    ...mistake(
      rest.length && firstScaled
        ? { left: sideFrom([...termsOf(firstScaled.left), ...rest]), right: scaled.right }
        : null,
      'everyTerm',
    ),
  ]
}

/** Subtracting a negative term as if it were positive: 6y − (−y) → 5y. */
function subtractSlip(state: SystemState, first: PairIndex): Equation | null {
  const [p, q] = [standardOf(state.pair[first]), standardOf(state.pair[otherIndex(first)])]
  if (!p || !q || ![q.x, q.y, q.c].some((c) => c.n < 0)) return null
  const slip: Linear = { x: sub(p.x, abs(q.x)), y: sub(p.y, abs(q.y)), c: sub(p.c, abs(q.c)) }
  return { left: linearSide({ ...slip, c: frac(0) }), right: num(slip.c) }
}

function combineMistakes(state: SystemState, move: Extract<PairMove, { kind: 'combine' }>) {
  return [
    ...mistake(combinedLine(state.pair, move.first, move.sign === 1 ? -1 : 1), 'combineSign'),
    ...mistake(move.sign === -1 ? subtractSlip(state, move.first) : null, 'sign'),
  ]
}

/** The value put in place of the other letter: x = 3 into y = −2x + 7 as 3 = −2x + 7. */
function backMistakes(state: SystemState): SystemMistake[] {
  const known = knownValue(state)
  if (!known) return []
  const wrong = otherLetter(known.letter)
  return PAIR_INDICES.flatMap((into) => {
    const target = backTarget(state, into)
    if (!equationHas(target, wrong)) return []
    return mistake(substituteIn(target, wrong, num(known.value)), 'wrongLetter')
  })
}

function mistakesOf(state: SystemState, move: PairMove): SystemMistake[] {
  switch (move.kind) {
    case 'isolate':
      return isolateMistakes(state.pair[move.index], move)
    case 'substitute':
      return substituteMistakes(state, move.from)
    case 'scale':
      return [
        ...scaleMistakes(state.pair[move.index], move),
        // Adding or subtracting before the coefficients match.
        ...mistake(combinedLine(state.pair, 0, -1), 'match'),
      ]
    case 'combine':
      return combineMistakes(state, move)
    case 'back':
      return []
  }
}

/** Wrong next lines, none of them equal to a correct line. */
export function systemMistakes(state: SystemState, method: SystemMethod): SystemMistake[] {
  const stage = systemStage(state)
  if (stage !== 'reduce' && stage !== 'back') return []
  const correct = correctSystemMoves(state, method).filter(isPairMove)
  const correctLines = correct.flatMap((move) => moveLine(state, move) ?? [])
  const candidates =
    stage === 'back' ? backMistakes(state) : correct.flatMap((move) => mistakesOf(state, move))
  return candidates.filter(
    ({ line }) =>
      !correctLines.some((right) => sameEquation(right, line)) && !isUnchanged(state, line),
  )
}

/** A "mistake" that just repeats an equation of the pair teaches nothing. */
const isUnchanged = (state: SystemState, line: Equation) =>
  state.pair.some((eq) => sameEquation(eq, line))
