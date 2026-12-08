/**
 * Which moves are correct now. Substitution isolates a letter (one standing
 * alone, coefficient ±1, when there is one) and puts it into the other
 * equation. Elimination clears fractions, multiplies so a letter's
 * coefficients match (with the fewest multiplications), then adds or
 * subtracts. Solving the one unknown and putting its value back are the same
 * for both methods.
 */
import { solveEquation } from '@/infra/math/equation/equation_analysis'
import { frac, isInteger, isOne, lcm, neg } from '@/infra/math/equation/equation_fraction'
import { proposeOperations } from '@/infra/math/equation/equation_rules'
import { activeIndex, isHelpful, stepsLeft } from '@/infra/math/equation/equation_solver'
import type { Equation } from '@/infra/math/equation/equation_types'
import { standardOf, type Linear } from './system_linear'
import {
  applySystemMove,
  backTarget,
  isolatedValue,
  moveLine,
  systemStage,
  type PairMove,
} from './system_moves'
import {
  LETTERS,
  PAIR_INDICES,
  type PairIndex,
  type SystemMethod,
  type SystemMove,
  type SystemState,
} from './system_types'

const MAX_ROUNDS = 12

/** Stable identity of a move, for deduping and comparing. */
export function systemMoveKey(move: SystemMove): string {
  switch (move.kind) {
    case 'isolate':
      return `isolate:${move.index}:${move.letter}`
    case 'substitute':
      return `substitute:${move.from}`
    case 'scale':
      return `scale:${move.index}:${move.value.n}/${move.value.d}`
    case 'combine':
      return `combine:${move.first}:${move.sign}`
    case 'back':
      return `back:${move.into}`
    case 'step': {
      const { op } = move
      return 'value' in op ? `step:${op.kind}:${op.value.n}/${op.value.d}` : `step:${op.kind}`
    }
  }
}

export const sameSystemMove = (a: SystemMove, b: SystemMove) =>
  systemMoveKey(a) === systemMoveKey(b)

const unique = <T extends SystemMove>(moves: T[]): T[] =>
  moves.filter((m, i) => moves.findIndex((other) => sameSystemMove(other, m)) === i)

export const isPairMove = (move: SystemMove): move is PairMove => move.kind !== 'step'

/** The one-unknown equation being solved (its unknown unmarked). */
export const activeEquation = (state: SystemState): Equation | null =>
  state.single && state.single.state[activeIndex(state.single.state)]

function substitutionMoves(state: SystemState): PairMove[] {
  const substitutions = PAIR_INDICES.map((from): PairMove => ({ kind: 'substitute', from })).filter(
    (move) => applySystemMove(state, move),
  )
  if (substitutions.length) return substitutions
  const isolations = PAIR_INDICES.flatMap((index) =>
    LETTERS.map((letter): PairMove => ({ kind: 'isolate', index, letter })),
  ).filter((move) => moveLine(state, move))
  const coefficient = (move: PairMove) =>
    move.kind === 'isolate' ? standardOf(state.pair[move.index])?.[move.letter] : undefined
  // A letter standing alone isolates without fractions; coefficient 1 before −1.
  const alone = isolations.filter((move) => {
    const c = coefficient(move)
    return !!c && (isOne(c) || isOne(neg(c)))
  })
  return alone.length
    ? [...alone].sort((a, b) => Number(!isOne(coefficient(a)!)) - Number(!isOne(coefficient(b)!)))
    : isolations
}

const hasFractions = (l: Linear) => [l.x, l.y, l.c].some((c) => !isInteger(c))

function eliminationMoves(state: SystemState): PairMove[] {
  // A letter whose coefficients are equal or opposite cancels now.
  const combines = PAIR_INDICES.flatMap((first) =>
    ([-1, 1] as const).map((sign): PairMove => ({ kind: 'combine', first, sign })),
  ).filter((move) => applySystemMove(state, move))
  if (combines.length) return combines

  const forms = state.pair.map(standardOf)
  if (forms.some((f) => !f)) return []
  const [p, q] = forms as Linear[]
  const clearing = PAIR_INDICES.flatMap((index): PairMove[] => {
    const f = [p, q][index]
    return hasFractions(f)
      ? [{ kind: 'scale', index, value: frac(lcm([f.x.d, f.y.d, f.c.d])) }]
      : []
  })
  if (clearing.length) return clearing

  // For each letter, the multiplications that make its coefficients match.
  const plans = LETTERS.flatMap((letter) => {
    const [a, b] = [Math.abs(p[letter].n), Math.abs(q[letter].n)]
    if (!a || !b) return []
    const common = lcm([a, b])
    const factors: Array<[PairIndex, number]> = [
      [0, common / a],
      [1, common / b],
    ]
    return [
      factors
        .filter(([, k]) => k > 1)
        .map(([index, k]): PairMove => ({ kind: 'scale', index, value: frac(k) })),
    ]
  })
  const fewest = Math.min(...plans.map((plan) => plan.length))
  return unique(plans.filter((plan) => plan.length === fewest).flat())
}

/** The correct moves now, the one the hint names first. */
export function correctSystemMoves(state: SystemState, method: SystemMethod): SystemMove[] {
  switch (systemStage(state)) {
    case 'done':
      return []
    case 'single': {
      const eq = activeEquation(state)!
      return unique(
        proposeOperations(eq)
          .filter((op) => isHelpful(eq, op))
          .map((op): SystemMove => ({ kind: 'step', op })),
      )
    }
    case 'back': {
      // Back into an isolated equation first: y = −2x + 7 needs one step.
      const rank = (into: PairIndex) => Number(!isolatedValue(backTarget(state, into)))
      return PAIR_INDICES.filter((into) => applySystemMove(state, { kind: 'back', into }))
        .sort((a, b) => rank(a) - rank(b))
        .map((into): SystemMove => ({ kind: 'back', into }))
    }
    case 'reduce':
      return method === 'substitution' ? substitutionMoves(state) : eliminationMoves(state)
  }
}

export const isCorrectSystemMove = (state: SystemState, method: SystemMethod, move: SystemMove) =>
  correctSystemMoves(state, method).some((m) => sameSystemMove(m, move))

/**
 * Steps to the end, taking the first correct move each time and counting the
 * one-unknown part with the equation engine; Infinity when it stalls.
 */
export function systemStepsLeft(state: SystemState, method: SystemMethod): number {
  let current = state
  let steps = 0
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const stage = systemStage(current)
    if (stage === 'done') return steps
    if (stage === 'single') {
      const eq = activeEquation(current)!
      const [value] = solveEquation(eq) ?? []
      const left = stepsLeft(eq)
      if (!value || left === Infinity) return Infinity
      steps += left
      current = {
        ...current,
        single: null,
        found: { ...current.found, [current.single!.letter]: value },
      }
      continue
    }
    const [move] = correctSystemMoves(current, method)
    const next = move && applySystemMove(current, move)
    if (!next) return Infinity
    current = next
    steps++
  }
  return Infinity
}
