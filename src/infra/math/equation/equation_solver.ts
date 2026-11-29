/**
 * Solver: when an equation is solved, how many steps are left (breadth-first
 * search over the rules' proposals), and whether a move helps. A move is
 * helpful when it leaves fewer steps to `x = k`.
 */
import { isOne, type Fraction } from './equation_fraction'
import { applyOperation } from './equation_apply'
import { equationKey } from './equation_latex'
import { loneX, proposeOperations } from './equation_rules'
import { asMonomial, containsX } from './equation_terms'
import type { Equation, EquationOperation, Expr, UnhelpfulReason } from './equation_types'

export const MAX_STEPS = 7
const MAX_STATES = 4000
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

function search(start: Equation, limit: number): number {
  if (getSolution(start)) return 0
  const seen = new Set([equationKey(start)])
  let frontier = [start]
  for (let depth = 1; depth <= limit && frontier.length; depth++) {
    const next: Equation[] = []
    for (const eq of frontier) {
      for (const op of proposeOperations(eq)) {
        const after = applyOperation(eq, op)
        const key = after && equationKey(after)
        if (!after || !key || seen.has(key)) continue
        if (getSolution(after)) return depth
        seen.add(key)
        next.push(after)
      }
      if (seen.size > MAX_STATES) return Infinity
    }
    frontier = next
  }
  return Infinity
}

const exact = new Map<string, number>()
const atLeast = new Map<string, number>()

function remember(memo: Map<string, number>, key: string, value: number) {
  if (memo.size > MEMO_LIMIT) memo.clear()
  memo.set(key, value)
}

/** Fewest steps to `x = k`, or Infinity when it takes more than `limit`. */
export function stepsLeft(eq: Equation, limit = MAX_STEPS): number {
  const key = equationKey(eq)
  const known = exact.get(key)
  if (known !== undefined) return known <= limit ? known : Infinity
  if ((atLeast.get(key) ?? 0) > limit) return Infinity
  const found = search(eq, limit)
  if (found === Infinity) remember(atLeast, key, limit + 1)
  else remember(exact, key, found)
  return found
}

export function isHelpful(eq: Equation, op: EquationOperation): boolean {
  const after = applyOperation(eq, op)
  const before = stepsLeft(eq)
  if (!after || before === Infinity || before === 0) return false
  return stepsLeft(after, before - 1) < before
}

export function getUnhelpfulReason(eq: Equation, op: EquationOperation): UnhelpfulReason {
  if (op.kind === 'add_x') return 'variable'
  const after = applyOperation(eq, op)
  const lone = after && loneX(after)
  if (lone && !isOne(lone.coef)) return 'divide'
  return op.kind === 'add_number' ? 'number' : 'clear'
}
