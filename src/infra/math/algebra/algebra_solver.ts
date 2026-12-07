/**
 * Walking a technique: its correct moves from a line (deduplicated), how many
 * steps are left (breadth-first search), the finished form, and replaying a
 * saved answer.
 */
import { exprLatex } from '@/infra/math/equation/equation_latex'
import type { Expr } from '@/infra/math/equation/equation_types'
import { expandRule } from './algebra_expand'
import { factorRule } from './algebra_factor'
import { orderRule } from './algebra_order'
import { reduceRule } from './algebra_reduce'
import type { AlgebraMove, AlgebraRule, AlgebraTechnique, MoveLabel } from './algebra_types'

export const ALGEBRA_RULES: Record<AlgebraTechnique, AlgebraRule> = {
  expand: expandRule,
  factor: factorRule,
  reduce: reduceRule,
  order: orderRule,
}

export const MAX_ALGEBRA_STEPS = 8
const MAX_STATES = 3000

/** Stable identity of a line, stored in answers and used to dedupe options. */
export const algebraKey = (e: Expr) => exprLatex(e)

export type KeyedMove = AlgebraMove & { key: string }

export function correctMoves(e: Expr, technique: AlgebraTechnique): KeyedMove[] {
  const own = algebraKey(e)
  return ALGEBRA_RULES[technique].moves(e).reduce<KeyedMove[]>((acc, move) => {
    const key = algebraKey(move.result)
    return key === own || acc.some((m) => m.key === key) ? acc : [...acc, { ...move, key }]
  }, [])
}

export const isAlgebraDone = (e: Expr, technique: AlgebraTechnique) =>
  ALGEBRA_RULES[technique].isDone(e)

/** Fewest moves to the finished form, or Infinity past the step or state limit. */
export function stepsLeft(start: Expr, technique: AlgebraTechnique): number {
  const counted = ALGEBRA_RULES[technique].steps?.(start)
  if (counted !== undefined) return counted
  if (isAlgebraDone(start, technique)) return 0
  const seen = new Set([algebraKey(start)])
  let frontier = [start]
  for (let depth = 1; depth <= MAX_ALGEBRA_STEPS && frontier.length; depth++) {
    const next: Expr[] = []
    for (const e of frontier) {
      for (const move of correctMoves(e, technique)) {
        if (seen.has(move.key)) continue
        if (isAlgebraDone(move.result, technique)) return depth
        seen.add(move.key)
        next.push(move.result)
      }
      if (seen.size > MAX_STATES) return Infinity
    }
    frontier = next
  }
  return Infinity
}

/** The finished form reached by always taking the first move, or null if it stalls. */
export function finalForm(start: Expr, technique: AlgebraTechnique): Expr | null {
  let current = start
  for (let step = 0; step <= MAX_ALGEBRA_STEPS * 2; step++) {
    if (isAlgebraDone(current, technique)) return current
    const [first] = correctMoves(current, technique)
    if (!first) return null
    current = first.result
  }
  return null
}

export interface PlayedMove {
  label: MoveLabel
  result: Expr
}

/** Replay saved line keys; stops at the first one that is not a correct move. */
export function replayAlgebra(
  start: Expr,
  technique: AlgebraTechnique,
  keys: readonly string[],
): PlayedMove[] {
  const played: PlayedMove[] = []
  for (const key of keys) {
    const current = played.at(-1)?.result ?? start
    const move = correctMoves(current, technique).find((m) => m.key === key)
    if (!move) break
    played.push({ label: move.label, result: move.result })
  }
  return played
}
