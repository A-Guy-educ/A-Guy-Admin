/**
 * Exact values of expressions (x may sit in a denominator) and the
 * equivalence test used to keep correct moves and mistakes apart.
 */
import {
  add,
  div,
  frac,
  fractionsEqual,
  isInteger,
  isZero,
  mul,
  neg,
  powExact,
  sqrtExact,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import type { Expr } from '@/infra/math/equation/equation_types'

/** Exact value at x, or null where it is undefined (÷0) or irrational. */
export function valueAt(e: Expr, x: Fraction): Fraction | null {
  switch (e.type) {
    case 'num':
      return e.value
    case 'var':
      return x
    case 'neg': {
      const v = valueAt(e.arg, x)
      return v && neg(v)
    }
    case 'sum':
      return e.terms.reduce<Fraction | null>((acc, t) => {
        const v = valueAt(t, x)
        return acc && v && add(acc, v)
      }, frac(0))
    case 'product':
      return e.factors.reduce<Fraction | null>((acc, f) => {
        const v = valueAt(f, x)
        return acc && v && mul(acc, v)
      }, frac(1))
    case 'quotient': {
      const [top, bottom] = [valueAt(e.num, x), valueAt(e.den, x)]
      return top && bottom && !isZero(bottom) ? div(top, bottom) : null
    }
    case 'power': {
      const [base, exponent] = [valueAt(e.base, x), valueAt(e.exponent, x)]
      if (!base || !exponent) return null
      if (!isInteger(exponent) || exponent.n >= 0) return powExact(base, exponent)
      const inverse = isZero(base) ? null : powExact(base, neg(exponent))
      return inverse && div(frac(1), inverse)
    }
    case 'sqrt': {
      const v = valueAt(e.arg, x)
      return v && sqrtExact(v)
    }
  }
}

// Fractions up to x⁴ over x⁴ differ in a numerator of degree ≤ 8, so 9
// agreeing points prove equality; extra points cover values where either
// side is undefined.
const SAMPLE_POINTS = [
  ...[-7, -5, -4, -3, -2, -1, 2, 3, 4, 5, 6, 7, 9, 11].map((n) => frac(n)),
  frac(1, 2),
  frac(-1, 2),
  frac(1, 3),
  frac(2, 3),
]
const POINTS_NEEDED = 9

/** Whether two expressions have the same value for every x where both are defined. */
export function equivalent(a: Expr, b: Expr): boolean {
  let agreeing = 0
  for (const x of SAMPLE_POINTS) {
    const [va, vb] = [valueAt(a, x), valueAt(b, x)]
    if (!va || !vb) continue
    if (!fractionsEqual(va, vb)) return false
    agreeing++
  }
  return agreeing >= POINTS_NEEDED
}
