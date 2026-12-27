/**
 * Authoring checks and student-facing summaries: whether a typed expression
 * can be practiced with a technique, where it ends up, and a numeric check
 * that the first and last lines are equal.
 */
import { frac, type Fraction } from '@/infra/math/equation/equation_fraction'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { EquationParseError, parseExpression } from '@/infra/math/equation/equation_parse'
import { parseArithmetic } from './arithmetic'
import type { Expr } from '@/infra/math/equation/equation_types'
import { ALGEBRA_RULES, finalForm, stepsLeft } from './algebra_solver'
import type { AlgebraTechnique } from './algebra_types'
import { valueAt } from './algebra_value'

export type AlgebraAnalysis =
  | { ok: true; expression: Expr; result: Expr; steps: number }
  | { ok: false; error: string }

const STUCK: Record<AlgebraTechnique, string> = {
  expand: 'The solver cannot open these brackets yet',
  factor: 'The solver cannot factor this one yet',
  reduce: 'This needs a factoring the solver does not know yet (no whole roots)',
  order: 'This exercise divides by 0 or has a power the solver cannot compute',
}

/** A typed line for the technique: numbers only for the order of operations. */
export const parseLine = (source: string, technique: AlgebraTechnique): Expr =>
  technique === 'order' ? parseArithmetic(source) : parseExpression(source)

function parsed(source: string, technique: AlgebraTechnique): Expr | string {
  try {
    return parseLine(source, technique)
  } catch (error) {
    if (error instanceof EquationParseError) return error.message
    throw error
  }
}

export function analyzeAlgebra(source: string, technique: AlgebraTechnique): AlgebraAnalysis {
  const expression = parsed(source, technique)
  if (typeof expression === 'string') return { ok: false, error: expression }
  const problem = ALGEBRA_RULES[technique].check(expression)
  if (problem) return { ok: false, error: problem }
  const steps = stepsLeft(expression, technique)
  const result = finalForm(expression, technique)
  if (!Number.isFinite(steps) || !result) return { ok: false, error: STUCK[technique] }
  return { ok: true, expression, result, steps }
}

/** The block's starting expression, or null when its text does not parse. */
export function algebraExpressionOf(block: {
  source?: string
  technique: AlgebraTechnique
}): Expr | null {
  const expression = block.source ? parsed(block.source, block.technique) : null
  return typeof expression === 'string' ? null : expression
}

export interface AlgebraCheck {
  x: Fraction
  start: { latex: string; value: Fraction }
  result: { latex: string; value: Fraction }
}

const CHECK_POINTS = [2, 3, 4, 5, -1, 7].map((n) => frac(n))

/** Both lines evaluated at a small x where both are defined. */
export function algebraCheck(start: Expr, result: Expr): AlgebraCheck | null {
  for (const x of CHECK_POINTS) {
    const [a, b] = [valueAt(start, x), valueAt(result, x)]
    if (a && b) {
      return {
        x,
        start: { latex: exprLatex(start, x), value: a },
        result: { latex: exprLatex(result, x), value: b },
      }
    }
  }
  return null
}
