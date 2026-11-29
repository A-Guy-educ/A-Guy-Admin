/**
 * Step types the solver knows. Each rule offers the moves worth searching
 * (`propose`) and plausible wrong moves (`mistakes`). Adding a new step type
 * (opening brackets, square roots…) means adding a rule here plus its case in
 * `applyOperation`; the solver and option picker pick it up automatically.
 */
import { frac, gcdOf, isInteger, isZero, lcm, neg, type Fraction } from './equation_fraction'
import { asMonomial, containsX, termsOf, type Monomial } from './equation_terms'
import type { Equation, EquationOperation, Expr } from './equation_types'

export interface EquationRule {
  propose: (eq: Equation) => EquationOperation[]
  mistakes: (eq: Equation) => EquationOperation[]
}

const sides = (eq: Equation) => [eq.left, eq.right]

/** Top-level single terms on both sides; null when some term is more complex. */
function allMonomials(eq: Equation): Monomial[] | null {
  const terms = sides(eq).flatMap(termsOf).map(asMonomial)
  return terms.every(Boolean) ? (terms as Monomial[]) : null
}

const moveOp = ({ coef, power }: Monomial): EquationOperation | null => {
  if (power > 1) return null
  return { kind: power === 1 ? 'add_x' : 'add_number', value: coef }
}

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

/** Multiply out fractions, divide by a common factor or by x's coefficient. */
const scale: EquationRule = {
  propose: (eq) => {
    const ops: EquationOperation[] = []
    const lone = loneX(eq)
    if (lone && isInteger(lone.coef)) ops.push({ kind: 'divide', value: lone.coef })
    const terms = allMonomials(eq)?.filter((m) => !isZero(m.coef))
    if (!terms?.length) return ops
    const denominator = lcm(terms.map((m) => m.coef.d))
    if (denominator > 1) ops.push({ kind: 'multiply', value: frac(denominator) })
    const common = gcdOf(terms.map((m) => m.coef.n))
    if (denominator === 1 && common > 1) ops.push({ kind: 'divide', value: frac(common) })
    return ops
  },
  mistakes: (eq) => {
    const lone = loneX(eq)
    if (!lone) return []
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

export const EQUATION_RULES: EquationRule[] = [moveTerm, scale, collect]

export const proposeOperations = (eq: Equation) => EQUATION_RULES.flatMap((r) => r.propose(eq))
export const mistakeOperations = (eq: Equation) => EQUATION_RULES.flatMap((r) => r.mistakes(eq))
