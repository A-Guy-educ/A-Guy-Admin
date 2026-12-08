/**
 * Authoring checks for a typed system, and the check shown to the student
 * once x and y are found: both values put into both equations.
 */
import {
  add,
  div,
  fractionLatex,
  fractionsEqual,
  isZero,
  mul,
  sub,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import { equationLatexWith } from '@/infra/math/equation/equation_latex'
import { EquationParseError, parseEquation } from '@/infra/math/equation/equation_parse'
import type { Equation, Expr } from '@/infra/math/equation/equation_types'
import { isConstant, linearOf, standardOf, type Linear } from './system_linear'
import { isolatedValue, startSystem } from './system_moves'
import { systemStepsLeft } from './system_solver'
import { SYSTEM_METHOD_NAMES, SYSTEM_METHODS, type Pair, type SystemMethod } from './system_types'

export interface SystemSolution {
  x: Fraction
  y: Fraction
}

export type SystemAnalysis =
  | {
      ok: true
      equations: Pair
      solution: SystemSolution
      /** Steps by each method, Infinity where the solver cannot. */
      steps: Record<SystemMethod, number>
    }
  | { ok: false; error: string }

const fail = (error: string): SystemAnalysis => ({ ok: false, error })

function parsed(source: string, index: number): Equation | string {
  try {
    return parseEquation(source, 'xy')
  } catch (error) {
    if (error instanceof EquationParseError) return `Equation ${index + 1}: ${error.message}`
    throw error
  }
}

/** The one point where the two lines meet, by Cramer's rule; null when there is not exactly one. */
function meeting(p: Linear, q: Linear): SystemSolution | null {
  const det = sub(mul(p.x, q.y), mul(q.x, p.y))
  if (isZero(det)) return null
  return {
    x: div(sub(mul(p.c, q.y), mul(q.c, p.y)), det),
    y: div(sub(mul(p.x, q.c), mul(q.x, p.c)), det),
  }
}

/** letter = number: nothing left to do with this equation. */
const isSolvedLine = (eq: Equation) => {
  const value = isolatedValue(eq)?.value
  const l = value && linearOf(value)
  return !!l && isConstant(l)
}

/**
 * Parse both equations and check that the solver can take a student to x and
 * y. With a method, that method must work; without one (the student picks),
 * both must.
 */
export function analyzeSystem(
  sources: readonly [string, string],
  method: SystemMethod | null = null,
): SystemAnalysis {
  const results = sources.map(parsed)
  const error = results.find((r): r is string => typeof r === 'string')
  if (error) return fail(error)
  const equations = results as [Equation, Equation]

  const forms = equations.map(standardOf)
  const nonlinear = forms.findIndex((f) => !f)
  if (nonlinear >= 0) {
    return fail(
      `Equation ${nonlinear + 1}: only x and y to the first power (no x², xy, or a letter in a denominator)`,
    )
  }
  const [p, q] = forms as [Linear, Linear]
  const empty = [p, q].findIndex(isConstant)
  if (empty >= 0) return fail(`Equation ${empty + 1} needs x or y`)

  const solution = meeting(p, q)
  if (!solution) {
    const sameLine =
      isZero(sub(mul(p.x, q.c), mul(q.x, p.c))) && isZero(sub(mul(p.y, q.c), mul(q.y, p.c)))
    return fail(
      sameLine
        ? 'Both equations are the same line: every point on it is a solution'
        : 'The lines are parallel: there is no solution',
    )
  }
  if (equations.every(isSolvedLine)) return fail('Already solved, nothing to do')

  const start = startSystem(equations)
  const steps = {
    substitution: systemStepsLeft(start, 'substitution'),
    elimination: systemStepsLeft(start, 'elimination'),
  }
  const stuck = (method ? [method] : SYSTEM_METHODS).find((m) => steps[m] === Infinity)
  if (stuck)
    return fail(`The solver cannot do this one by ${SYSTEM_METHOD_NAMES[stuck].toLowerCase()} yet`)
  return { ok: true, equations, solution, steps }
}

export interface SystemCheckLine {
  substituted: { left: string; right: string }
  evaluated: { left: string; right: string }
  holds: boolean
}

function valueAt(side: Expr, { x, y }: SystemSolution): Fraction | null {
  const l = linearOf(side)
  return l && add(add(mul(l.x, x), mul(l.y, y)), l.c)
}

/** Put x and y into each original equation: the substituted line and both values. */
export function systemCheck(original: Pair, solution: SystemSolution): SystemCheckLine[] | null {
  const lines = original.map((eq) => {
    const [left, right] = [valueAt(eq.left, solution), valueAt(eq.right, solution)]
    if (!left || !right) return null
    return {
      substituted: equationLatexWith(eq, { values: solution }),
      evaluated: { left: fractionLatex(left), right: fractionLatex(right) },
      holds: fractionsEqual(left, right),
    }
  })
  return lines.every(Boolean) ? (lines as SystemCheckLine[]) : null
}
