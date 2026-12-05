/**
 * Step types the solver knows. Each rule offers the moves worth searching
 * (`propose`) and plausible wrong moves (`mistakes`). Adding a new step type
 * (square roots…) means adding a rule here plus its case in `applyOperation`;
 * the solver and option picker pick it up automatically.
 */
import { hasBrackets } from '@/infra/math/algebra/algebra_expand'
import { isUnit, monomialOf, splitTerm } from '@/infra/math/algebra/algebra_terms'
import { frac, gcdOf, isInteger, isZero, lcm, neg, type Fraction } from './equation_fraction'
import { asMonomial, containsX, polynomial, termsOf, type Monomial } from './equation_terms'
import type { Equation, EquationOperation, Expr } from './equation_types'

export interface EquationRule {
  propose: (eq: Equation) => EquationOperation[]
  mistakes: (eq: Equation) => EquationOperation[]
}

const sides = (eq: Equation) => [eq.left, eq.right]

/** Every coefficient once brackets and fractions are multiplied out; null if not polynomial. */
function expandedCoefficients(eq: Equation): Fraction[] | null {
  const polys = sides(eq).flatMap(termsOf).map(polynomial)
  if (!polys.every(Boolean)) return null
  return (polys as Fraction[][]).flat().filter((c) => !isZero(c))
}

const MOVE_KINDS = ['add_number', 'add_x', 'add_x2'] as const

const moveOp = ({ coef, power }: Monomial): EquationOperation | null =>
  power <= 2 ? { kind: MOVE_KINDS[power], value: coef } : null

/** `c·x = k` (either way round), or null. */
export function loneX(eq: Equation): { coef: Fraction; constant: Fraction } | null {
  for (const [xSide, other] of [
    [eq.left, eq.right],
    [eq.right, eq.left],
  ] as Array<[Expr, Expr]>) {
    const [m, k] = [asMonomial(xSide), asMonomial(other)]
    if (m?.power === 1 && k?.power === 0 && !containsX(other)) {
      return { coef: m.coef, constant: k.coef }
    }
  }
  return null
}

/** Subtract (or add) a term from both sides to cancel it. */
const moveTerm: EquationRule = {
  propose: (eq) =>
    sides(eq)
      .flatMap(termsOf)
      .flatMap((t) => {
        const m = asMonomial(t)
        const op = m && !isZero(m.coef) && moveOp({ ...m, coef: neg(m.coef) })
        return op ? [op] : []
      }),
  // Adding the term instead of subtracting it: the classic sign slip.
  mistakes: (eq) =>
    sides(eq)
      .flatMap(termsOf)
      .flatMap((t) => {
        const m = asMonomial(t)
        const op = m && moveOp(m)
        return op ? [op] : []
      }),
}

/**
 * Multiply out fractions (by the common denominator, so (x + 1)/2 + x/3 → ·6),
 * divide by a common factor (3(x − 2) = 9 → ÷3) or by x's coefficient.
 */
const scale: EquationRule = {
  propose: (eq) => {
    const ops: EquationOperation[] = []
    const lone = loneX(eq)
    if (lone && isInteger(lone.coef)) ops.push({ kind: 'divide', value: lone.coef })
    const coefs = expandedCoefficients(eq)
    if (!coefs?.length) return ops
    const denominator = lcm(coefs.map((c) => c.d))
    if (denominator > 1) ops.push({ kind: 'multiply', value: frac(denominator) })
    const common = gcdOf(coefs.map((c) => c.n))
    if (denominator === 1 && common > 1) ops.push({ kind: 'divide', value: frac(common) })
    return ops
  },
  mistakes: (eq) => {
    const lone = loneX(eq)
    if (!lone) return fractionMistakes(eq)
    const { coef, constant } = lone
    // x/2 = 3: dividing where multiplying was needed.
    if (!isInteger(coef)) return [{ kind: 'divide', value: frac(coef.d) }]
    const ops: EquationOperation[] = [
      { kind: 'divide', value: neg(coef) },
      { kind: 'multiply', value: coef },
      { kind: 'add_number', value: neg(coef) },
    ]
    return isInteger(constant) ? [{ kind: 'divide', value: constant }, ...ops] : ops
  },
}

/** The common denominator of every fraction in the equation; 1 when there are none. */
export function commonDenominator(eq: Equation): number {
  const coefs = expandedCoefficients(eq)
  return coefs?.length ? lcm(coefs.map((c) => c.d)) : 1
}

/** Clearing fractions wrongly: dividing by the denominator, or multiplying by only one of several. */
function fractionMistakes(eq: Equation): EquationOperation[] {
  const denominator = commonDenominator(eq)
  if (denominator === 1) return []
  const denominators = [...new Set((expandedCoefficients(eq) ?? []).map((c) => c.d))]
  return [
    { kind: 'divide', value: frac(denominator) },
    ...denominators
      .filter((d) => d > 1 && d < denominator)
      .map((d): EquationOperation => ({ kind: 'multiply', value: frac(d) })),
  ]
}

/** Open the brackets on both sides. */
const brackets: EquationRule = {
  propose: (eq) => (sides(eq).some(hasBrackets) ? [{ kind: 'expand' }] : []),
  // Cancelling a number inside the brackets as if they were not there: 3(x − 2) = 9 → +2.
  mistakes: (eq) =>
    sides(eq)
      .flatMap(termsOf)
      .flatMap((term) => {
        const split = splitTerm(term)
        if (!split?.brackets.length || isUnit(split.outer)) return []
        return split.brackets.flat().flatMap((inner): EquationOperation[] => {
          const m = monomialOf(inner)
          return m && m.power === 0 && !isZero(m.coef)
            ? [{ kind: 'add_number', value: neg(m.coef) }]
            : []
        })
      }),
}

/** Combine like terms on a side that has more than one of a kind. */
const collect: EquationRule = {
  propose: (eq) => {
    const repeats = sides(eq).some((side) => {
      const powers = termsOf(side).flatMap((t) => {
        const m = asMonomial(t)
        return m ? [m.power] : []
      })
      return new Set(powers).size < powers.length
    })
    return repeats ? [{ kind: 'collect' }] : []
  },
  mistakes: () => [],
}

/**
 * Quadratics: factor a side when the other is 0, then set each factor to 0;
 * or take the square root of x² = k. The moves only apply where they fit
 * (see applyMove), so they are proposed whenever x² is involved.
 */
const quadratic: EquationRule = {
  propose: (eq) => {
    const p = polynomial({ type: 'sum', terms: [eq.left, { type: 'neg', arg: eq.right }] })
    const zeroSide = sides(eq).some((side) => {
      const q = polynomial(side)
      return !!q && q.length === 1 && isZero(q[0])
    })
    if (!zeroSide && (!p || p.length < 3)) return []
    return [{ kind: 'factor' }, { kind: 'zero_product' }, { kind: 'sqrt' }]
  },
  mistakes: () => [],
}

export const EQUATION_RULES: EquationRule[] = [moveTerm, scale, collect, brackets, quadratic]

export const proposeOperations = (eq: Equation) => EQUATION_RULES.flatMap((r) => r.propose(eq))
export const mistakeOperations = (eq: Equation) => EQUATION_RULES.flatMap((r) => r.mistakes(eq))
