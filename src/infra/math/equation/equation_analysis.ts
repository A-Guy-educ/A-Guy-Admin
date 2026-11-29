/**
 * Authoring checks for a typed equation, and the substitution check shown to
 * the student once x is found.
 */
import { div, fractionLatex, fractionsEqual, neg, type Fraction } from './equation_fraction'
import { EquationParseError, parseEquation } from './equation_parse'
import { equationLatex } from './equation_latex'
import { getSolution, stepsLeft } from './equation_solver'
import { containsX, evaluate, polynomial } from './equation_terms'
import type { Equation } from './equation_types'

export type EquationAnalysis =
  | { ok: true; equation: Equation; solution: Fraction; steps: number }
  | { ok: false; error: string }

/** x for an equation that is linear in x, otherwise null. */
export function solveEquation(eq: Equation): Fraction | null {
  const p = polynomial({ type: 'sum', terms: [eq.left, { type: 'neg', arg: eq.right }] })
  if (!p || p.length !== 2) return null
  return div(neg(p[0]), p[1])
}

/** Parse and check that the solver can take a student from this line to x = k. */
export function analyzeEquation(source: string): EquationAnalysis {
  let equation: Equation
  try {
    equation = parseEquation(source)
  } catch (error) {
    if (error instanceof EquationParseError) return { ok: false, error: error.message }
    throw error
  }
  if (!containsX(equation.left) && !containsX(equation.right)) {
    return { ok: false, error: 'Add the unknown x' }
  }
  const p = polynomial({
    type: 'sum',
    terms: [equation.left, { type: 'neg', arg: equation.right }],
  })
  if (!p) return { ok: false, error: 'Roots or x in a denominator are not supported yet' }
  if (p.length > 2) return { ok: false, error: 'Only linear equations for now (no x², x·x)' }
  const solution = solveEquation(equation)
  if (!solution) return { ok: false, error: 'No single solution: x cancels out' }
  if (getSolution(equation)) return { ok: false, error: 'Already solved, nothing to do' }
  const steps = stepsLeft(equation)
  if (steps === Infinity) {
    return { ok: false, error: 'The solver cannot do this one yet (e.g. opening brackets)' }
  }
  return { ok: true, equation, solution, steps }
}

export interface SubstitutionCheck {
  substituted: { left: string; right: string }
  evaluated: { left: string; right: string }
  holds: boolean
}

/** Plug x into the original equation: the substituted line and both values. */
export function substitutionCheck(original: Equation, x: Fraction): SubstitutionCheck | null {
  const [left, right] = [evaluate(original.left, x), evaluate(original.right, x)]
  if (!left || !right) return null
  return {
    substituted: equationLatex(original, x),
    evaluated: { left: fractionLatex(left), right: fractionLatex(right) },
    holds: fractionsEqual(left, right),
  }
}
