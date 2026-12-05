/**
 * Authoring checks for a typed equation, and the substitution check shown to
 * the student once x is found.
 */
import {
  add,
  div,
  frac,
  fractionLatex,
  fractionsEqual,
  mul,
  neg,
  sqrtExact,
  sub,
  type Fraction,
} from './equation_fraction'
import { EquationParseError, parseEquation } from './equation_parse'
import { equationLatex } from './equation_latex'
import { getSolution, stepsLeft } from './equation_solver'
import { containsX, evaluate, polynomial } from './equation_terms'
import type { Equation } from './equation_types'

export type EquationAnalysis =
  | { ok: true; equation: Equation; solutions: Fraction[]; steps: number }
  | { ok: false; error: string }

const bothSides = (eq: Equation) =>
  polynomial({ type: 'sum', terms: [eq.left, { type: 'neg', arg: eq.right }] })

/** b² − 4ac of a quadratic given as [c, b, a]. */
const discriminant = ([c, b, a]: Fraction[]) => sub(mul(b, b), mul(frac(4), mul(a, c)))

/**
 * Every x of a linear or quadratic equation, larger first, when they are
 * whole numbers or fractions; null otherwise (no solution, irrational roots).
 */
export function solveEquation(eq: Equation): Fraction[] | null {
  const p = bothSides(eq)
  if (p?.length === 2) return [div(neg(p[0]), p[1])]
  if (p?.length !== 3) return null
  const [, b, a] = p
  const root = sqrtExact(discriminant(p))
  if (!root) return null
  const [x1, x2] = [add(neg(b), root), sub(neg(b), root)].map((top) => div(top, mul(frac(2), a)))
  const [big, small] = x1.n * x2.d >= x2.n * x1.d ? [x1, x2] : [x2, x1]
  return fractionsEqual(big, small) ? [big] : [big, small]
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
  const p = bothSides(equation)
  if (!p) return { ok: false, error: 'Roots or x in a denominator are not supported yet' }
  if (p.length > 3) return { ok: false, error: 'Up to x² for now' }
  if (p.length < 2) return { ok: false, error: 'No single solution: x cancels out' }
  if (p.length === 3 && discriminant(p).n < 0) return { ok: false, error: 'No real solution' }
  const solutions = solveEquation(equation)
  if (!solutions) {
    return {
      ok: false,
      error: 'The solutions are not whole numbers or fractions (no quadratic formula yet)',
    }
  }
  if (getSolution(equation)) return { ok: false, error: 'Already solved, nothing to do' }
  const steps = stepsLeft(equation)
  if (steps === Infinity) {
    return { ok: false, error: 'The solver cannot do this one yet' }
  }
  return { ok: true, equation, solutions, steps }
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
