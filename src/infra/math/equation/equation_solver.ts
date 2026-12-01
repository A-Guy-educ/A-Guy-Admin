/**
 * Solver: when a line is solved, how many steps are left (breadth-first
 * search over the rules' proposals), and whether a move helps. A move is
 * helpful when it leaves fewer steps to `x = k` (or to every `x = k` of a
 * split line, each alternative being solved on its own).
 */
import { hasBrackets } from '@/infra/math/algebra/algebra_expand'
import { fractionsEqual, isOne, type Fraction } from './equation_fraction'
import { applyOperation } from './equation_apply'
import { equationKey, isRewrite } from './equation_latex'
import { commonDenominator, loneX, proposeOperations } from './equation_rules'
import { applyMove } from './equation_split'
import { asMonomial, containsX } from './equation_terms'
import type {
  Equation,
  EquationOperation,
  EquationState,
  Expr,
  UnhelpfulReason,
} from './equation_types'

export const MAX_STEPS = 8
const MAX_STATES = 6000
const MEMO_LIMIT = 5000

/** k when the equation reads `x = k` or `k = x`, otherwise null. */
export function getSolution(eq: Equation): Fraction | null {
  const pairs: Array<[Expr, Expr]> = [
    [eq.left, eq.right],
    [eq.right, eq.left],
  ]
  for (const [xSide, other] of pairs) {
    const [m, k] = [asMonomial(xSide), asMonomial(other)]
    if (m?.power === 1 && isOne(m.coef) && k?.power === 0 && !containsX(other)) return k.coef
  }
  return null
}

export const stateKey = (state: EquationState) => state.map(equationKey).join(' or ')

/** The first alternative still to solve, or −1 when every one reads x = k. */
export const activeIndex = (state: EquationState) => state.findIndex((eq) => !getSolution(eq))

/** The move applied to the alternative being solved; a split replaces it in place. */
export function applyToState(state: EquationState, op: EquationOperation): EquationState | null {
  const i = activeIndex(state)
  const next = i < 0 ? null : applyMove(state[i], op)
  return next && [...state.slice(0, i), ...next, ...state.slice(i + 1)]
}

export function applyMoves(
  start: Equation,
  operations: readonly EquationOperation[],
): EquationState | null {
  return operations.reduce<EquationState | null>((acc, op) => acc && applyToState(acc, op), [start])
}

/** Every x once the whole line is solved (each value once), otherwise null. */
export function stateSolutions(state: EquationState): Fraction[] | null {
  const values = state.map(getSolution)
  if (values.some((v) => v === null)) return null
  const found = values as Fraction[]
  return found.filter((v, i) => found.findIndex((w) => fractionsEqual(w, v)) === i)
}

const operationKey = (op: EquationOperation) =>
  'value' in op ? `${op.kind}:${op.value.n}/${op.value.d}` : op.kind

interface Search {
  steps: number
  /** Keys of the first moves that start a shortest path. */
  firstMoves: Set<string>
}

const UNSOLVABLE: Search = { steps: Infinity, firstMoves: new Set() }

type Layer = Map<string, { state: EquationState; firstMoves: Set<string> }>

/** Add a line to the next layer, merging the first moves of every route to it. */
function reach(layer: Layer, state: EquationState, firstMoves: Iterable<string>) {
  const key = stateKey(state)
  const entry = layer.get(key) ?? { state, firstMoves: new Set<string>() }
  for (const move of firstMoves) entry.firstMoves.add(move)
  layer.set(key, entry)
}

/**
 * Breadth-first search to every `x = k`, remembering which first moves each
 * line was reached by, so one search tells both the distance and which moves
 * start a shortest path.
 */
function search(start: Equation): Search {
  if (getSolution(start)) return { steps: 0, firstMoves: new Set() }
  const seen = new Set([equationKey(start)])
  let layer: Layer = new Map()
  for (const op of proposeOperations(start)) {
    const after = applyToState([start], op)
    if (after && !seen.has(stateKey(after))) reach(layer, after, [operationKey(op)])
  }
  for (let depth = 1; depth <= MAX_STEPS && layer.size; depth++) {
    const entries = [...layer.values()]
    const solved = entries.filter((entry) => stateSolutions(entry.state))
    if (solved.length) {
      return { steps: depth, firstMoves: new Set(solved.flatMap((e) => [...e.firstMoves])) }
    }
    for (const key of layer.keys()) seen.add(key)
    const next: Layer = new Map()
    for (const { state, firstMoves } of entries) {
      for (const op of proposeOperations(state[activeIndex(state)])) {
        const after = applyToState(state, op)
        if (after && !seen.has(stateKey(after))) reach(next, after, firstMoves)
      }
      if (seen.size + next.size > MAX_STATES) return UNSOLVABLE
    }
    layer = next
  }
  return UNSOLVABLE
}

const searches = new Map<string, Search>()

function searched(eq: Equation): Search {
  const key = equationKey(eq)
  const known = searches.get(key)
  if (known) return known
  if (searches.size > MEMO_LIMIT) searches.clear()
  const found = search(eq)
  searches.set(key, found)
  return found
}

/** Fewest steps to `x = k` (every one, after a split), or Infinity past the limits. */
export const stepsLeft = (eq: Equation): number => searched(eq).steps

/** Steps left when alternatives are solved one after another. */
const stepsAfter = (alternatives: Equation[]) =>
  alternatives.reduce((sum, eq) => sum + stepsLeft(eq), 0)

/**
 * A move helps when it starts a shortest path to `x = k`. A rewrite or split
 * (opening brackets, combining, factoring, each factor = 0, square root) only
 * changes how the line is written, so it helps as long as it does not lead
 * further away: 3(x − 2) = 9 may also start with ÷3.
 */
export function isHelpful(eq: Equation, op: EquationOperation): boolean {
  const { steps, firstMoves } = searched(eq)
  if (steps === Infinity || steps === 0) return false
  if (firstMoves.has(operationKey(op))) return true
  if (!isRewrite(op)) return false
  const after = applyMove(eq, op)
  return !!after && stepsAfter(after) <= steps
}

export function getUnhelpfulReason(eq: Equation, op: EquationOperation): UnhelpfulReason {
  if (op.kind === 'add_x' || op.kind === 'add_x2') return 'variable'
  // 3(x − 2) = 9 → +2: the −2 belongs to the bracket, not to the side.
  if (op.kind === 'add_number' && (hasBrackets(eq.left) || hasBrackets(eq.right))) {
    return 'brackets'
  }
  const after = applyOperation(eq, op)
  const lone = after && loneX(after)
  if (lone && !isOne(lone.coef)) return 'divide'
  const scaling = op.kind === 'multiply' || op.kind === 'divide'
  if (scaling && commonDenominator(eq) > 1) return 'fraction'
  return op.kind === 'add_number' ? 'number' : 'clear'
}
