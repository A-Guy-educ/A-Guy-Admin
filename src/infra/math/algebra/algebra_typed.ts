/**
 * What the student types at the higher independence levels — the blank of the
 * next line ("complete") or the whole next line ("write") — and the hint for
 * the line they are on.
 */
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { EquationParseError } from '@/infra/math/equation/equation_parse'
import { termsOf } from '@/infra/math/equation/equation_terms'
import type { Expr } from '@/infra/math/equation/equation_types'
import { parseLine } from './algebra_analysis'
import { orderPriorityNow } from './algebra_order'
import type { KeyedMove } from './algebra_solver'
import type { AlgebraTechnique, MoveLabel } from './algebra_types'
import { equivalent } from './algebra_value'
import { arithmeticText } from './arithmetic'

function typedLine(source: string, technique: AlgebraTechnique): Expr | null {
  try {
    return parseLine(source, technique)
  } catch (error) {
    if (error instanceof EquationParseError) return null
    throw error
  }
}

/** Whether the typed blank has the value that belongs there; null when it cannot be read. */
export function fillsHole(
  typed: string,
  move: KeyedMove,
  technique: AlgebraTechnique,
): boolean | null {
  const expr = typedLine(typed, technique)
  if (!expr) return null
  return !!move.hole && equivalent(expr, move.hole.filler)
}

const termKey = (e: Expr) =>
  termsOf(e)
    .map((term) => exprLatex(term))
    .sort()
    .join('|')

/**
 * The correct move whose next line was typed, null when it matches none, or
 * 'unreadable'. Terms may come in any order, except in the order of operations,
 * where the line is checked as written.
 */
export function typedMove(
  typed: string,
  moves: KeyedMove[],
  technique: AlgebraTechnique,
): KeyedMove | 'unreadable' | null {
  const expr = typedLine(typed, technique)
  if (!expr) return 'unreadable'
  const exact = moves.find((m) => m.key === exprLatex(expr))
  if (exact || technique === 'order') return exact ?? null
  return moves.find((m) => termKey(m.result) === termKey(expr)) ?? null
}

/** Order of operations: which rule picks the next operation. Otherwise: the move to try. */
export type AlgebraHint =
  | { kind: 'brackets' | 'powers' | 'multiplyFirst' | 'leftToRight' }
  | { kind: 'move'; label: MoveLabel }

const ORDER_HINTS = ['brackets', 'powers', 'multiplyFirst', 'leftToRight'] as const

export function algebraHint(
  e: Expr,
  technique: AlgebraTechnique,
  moves: KeyedMove[],
): AlgebraHint | null {
  if (technique === 'order') {
    const rule = orderPriorityNow(e)
    return rule === null ? null : { kind: ORDER_HINTS[rule] }
  }
  return moves[0] ? { kind: 'move', label: moves[0].label } : null
}

/**
 * The beginning of the next line, typed in for the student as the hint at the
 * "write" level: the first number and the sign after it (3 + …), or half of a
 * lone number. Order of operations only.
 */
export function lineStart(move: KeyedMove, technique: AlgebraTechnique): string {
  if (technique !== 'order') return ''
  const text = arithmeticText(move.result)
  const sign = [...text].findIndex((ch, i) => i > 0 && '+−×÷^'.includes(ch))
  if (sign > 0 && sign < text.length - 1) return `${text.slice(0, sign + 1)} `
  return text.length > 1 ? text.slice(0, Math.floor(text.length / 2)) : ''
}
