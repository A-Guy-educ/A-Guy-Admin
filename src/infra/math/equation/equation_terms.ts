/**
 * Algebraic views of an expression: as a polynomial in x, as a single term
 * (coefficient·x^power), and as the list of terms on one side.
 */
import {
  add,
  div,
  frac,
  isInteger,
  isOne,
  isZero,
  mul,
  neg,
  powExact,
  sqrtExact,
  type Fraction,
} from './equation_fraction'
import { X, num, type Expr } from './equation_types'

export const MAX_DEGREE = 4

/** Coefficients by power of x; null when the expression is not a polynomial. */
export type Polynomial = Fraction[]

const trim = (p: Polynomial): Polynomial => {
  const out = [...p]
  while (out.length > 1 && isZero(out[out.length - 1])) out.pop()
  return out
}

const addPoly = (p: Polynomial, q: Polynomial): Polynomial =>
  trim(
    Array.from({ length: Math.max(p.length, q.length) }, (_, k) =>
      add(p[k] ?? frac(0), q[k] ?? frac(0)),
    ),
  )

function mulPoly(p: Polynomial, q: Polynomial): Polynomial | null {
  if (p.length + q.length - 2 > MAX_DEGREE) return null
  const out: Polynomial = Array.from({ length: p.length + q.length - 1 }, () => frac(0))
  p.forEach((a, i) => q.forEach((b, j) => (out[i + j] = add(out[i + j], mul(a, b)))))
  return trim(out)
}

const constantOf = (p: Polynomial | null) => (p && p.length === 1 ? p[0] : null)

export function polynomial(e: Expr): Polynomial | null {
  switch (e.type) {
    case 'num':
      return [e.value]
    case 'var':
      return [frac(0), frac(1)]
    case 'neg': {
      const p = polynomial(e.arg)
      return p && p.map(neg)
    }
    case 'sum':
      return e.terms.reduce<Polynomial | null>(
        (acc, t) => {
          const p = polynomial(t)
          return acc && p && addPoly(acc, p)
        },
        [frac(0)],
      )
    case 'product':
      return e.factors.reduce<Polynomial | null>(
        (acc, f) => {
          const p = polynomial(f)
          return acc && p && mulPoly(acc, p)
        },
        [frac(1)],
      )
    case 'quotient': {
      const [top, den] = [polynomial(e.num), constantOf(polynomial(e.den))]
      return top && den && !isZero(den) ? top.map((c) => div(c, den)) : null
    }
    case 'power': {
      const [base, exponent] = [polynomial(e.base), constantOf(polynomial(e.exponent))]
      if (!base || !exponent) return null
      const constant = constantOf(base)
      if (constant) {
        const value = powExact(constant, exponent)
        return value && [value]
      }
      if (!isInteger(exponent) || exponent.n < 0 || exponent.n > MAX_DEGREE) return null
      let out: Polynomial | null = [frac(1)]
      for (let i = 0; i < exponent.n && out; i++) out = mulPoly(out, base)
      return out
    }
    case 'sqrt': {
      const inner = constantOf(polynomial(e.arg))
      const root = inner && sqrtExact(inner)
      return root ? [root] : null
    }
  }
}

/** Whether x appears anywhere, even if it cancels (x − x). */
export function containsX(e: Expr): boolean {
  switch (e.type) {
    case 'num':
      return false
    case 'var':
      return true
    case 'sum':
      return e.terms.some(containsX)
    case 'product':
      return e.factors.some(containsX)
    case 'neg':
    case 'sqrt':
      return containsX(e.arg)
    case 'quotient':
      return containsX(e.num) || containsX(e.den)
    case 'power':
      return containsX(e.base) || containsX(e.exponent)
  }
}

/** Exact value of the expression at x, or null (irrational root, ÷0, not polynomial). */
export function evaluate(e: Expr, x: Fraction): Fraction | null {
  const p = polynomial(e)
  if (!p) return null
  return p.reduceRight((acc, c) => add(mul(acc, x), c), frac(0))
}

export interface Monomial {
  coef: Fraction
  power: number
}

/** A single term (not a sum) whose value is coefficient·x^power. */
export function asMonomial(e: Expr): Monomial | null {
  if (e.type === 'sum') return null
  const p = polynomial(e)
  if (!p) return null
  const powers = p.flatMap((c, k) => (isZero(c) ? [] : [k]))
  if (powers.length > 1) return null
  const power = powers[0] ?? 0
  return { coef: p[power], power }
}

export function fromMonomial({ coef, power }: Monomial): Expr {
  if (power === 0) return num(coef)
  const xPart: Expr = power === 1 ? X : { type: 'power', base: X, exponent: num(frac(power)) }
  if (isOne(coef)) return xPart
  if (isOne(neg(coef))) return { type: 'neg', arg: xPart }
  return { type: 'product', factors: [num(coef), xPart] }
}

export const termsOf = (side: Expr): Expr[] => (side.type === 'sum' ? side.terms : [side])

/** Rebuild a side from its terms, dropping literal zeros. */
export function sideFrom(terms: Expr[]): Expr {
  const kept = terms.filter((t) => !(t.type === 'num' && isZero(t.value)))
  if (kept.length === 0) return num(frac(0))
  return kept.length === 1 ? kept[0] : { type: 'sum', terms: kept }
}
