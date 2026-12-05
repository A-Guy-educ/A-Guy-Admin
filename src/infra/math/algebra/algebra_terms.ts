/**
 * Building blocks shared by the algebra techniques: single terms as
 * coefficient·x^power, a term split into its coefficient and brackets, and
 * rebuilding expressions from those pieces.
 */
import {
  abs,
  add,
  div,
  frac,
  gcdOf,
  isInteger,
  isOne,
  isZero,
  mul,
  neg,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import {
  asMonomial,
  fromMonomial,
  sideFrom,
  type Monomial,
} from '@/infra/math/equation/equation_terms'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { num, type Expr } from '@/infra/math/equation/equation_types'

export const UNIT: Monomial = { coef: frac(1), power: 0 }

export const mulMono = (a: Monomial, b: Monomial): Monomial => ({
  coef: mul(a.coef, b.coef),
  power: a.power + b.power,
})

export const divMono = (a: Monomial, b: Monomial): Monomial => ({
  coef: div(a.coef, b.coef),
  power: a.power - b.power,
})

export const negMono = (m: Monomial): Monomial => ({ ...m, coef: neg(m.coef) })

export const isUnit = (m: Monomial) => isOne(m.coef) && m.power === 0

/** Whether a bracket (a sum) appears anywhere inside. */
export function hasSum(e: Expr): boolean {
  switch (e.type) {
    case 'sum':
      return true
    case 'num':
    case 'var':
      return false
    case 'neg':
    case 'sqrt':
      return hasSum(e.arg)
    case 'product':
      return e.factors.some(hasSum)
    case 'quotient':
      return hasSum(e.num) || hasSum(e.den)
    case 'power':
      return hasSum(e.base) || hasSum(e.exponent)
  }
}

/** A bracket-free term as coefficient·x^power: 2·3x → 6x, −x·x → −x². */
export const monomialOf = (e: Expr): Monomial | null => (hasSum(e) ? null : asMonomial(e))

/** Monomials of non-zero whole-number terms, or null if any term is not one. */
export function wholeTerms(terms: Expr[]): Monomial[] | null {
  const monos = terms.map(monomialOf)
  const whole = (m: Monomial | null): m is Monomial =>
    m !== null && isInteger(m.coef) && !isZero(m.coef)
  return monos.every(whole) ? monos : null
}

const factorsOf = (e: Expr): Expr[] => {
  if (e.type === 'product') return e.factors.flatMap(factorsOf)
  if (e.type === 'neg') return [num(frac(-1)), ...factorsOf(e.arg)]
  return [e]
}

export interface SplitTerm {
  outer: Monomial
  brackets: Expr[][]
}

/** A bracket's terms, once, or as often as its whole power says: (x − 3)² → twice. */
function bracketsOf(f: Expr): Expr[][] | null {
  if (f.type === 'sum') return [f.terms]
  if (f.type !== 'power' || f.base.type !== 'sum') return null
  const exponent = asMonomial(f.exponent)
  const count = exponent?.power === 0 && isInteger(exponent.coef) ? exponent.coef.n : 0
  if (count < 1 || count > 4) return null
  const terms = f.base.terms
  return Array.from({ length: count }, () => terms)
}

/**
 * A term as its coefficient times its brackets: −2x(x − 3) → −2x · [x, −3],
 * (x + 1)² → [x, 1] · [x, 1]. Null when a factor is neither a monomial nor a
 * bracket (a root of x, a bracket in a fraction).
 */
export function splitTerm(term: Expr): SplitTerm | null {
  const factors = factorsOf(term)
  const groups = factors.map(bracketsOf)
  const monos = factors.filter((_, i) => !groups[i]).map(monomialOf)
  if (monos.some((m) => m === null)) return null
  return {
    outer: (monos as Monomial[]).reduce(mulMono, UNIT),
    brackets: groups.flatMap((g) => g ?? []),
  }
}

/** Identical brackets written once with a power: (x − 3)(x − 3) → (x − 3)². */
function grouped(brackets: Expr[]): Expr[] {
  const keys = brackets.map((b) => exprLatex(b))
  return brackets.flatMap((b, i): Expr[] => {
    if (keys.indexOf(keys[i]) !== i) return []
    const count = keys.filter((k) => k === keys[i]).length
    return count === 1 ? [b] : [{ type: 'power', base: b, exponent: num(frac(count)) }]
  })
}

/** A bracket of monomials, kept as a sum even with one term so it prints as x(x). */
export const bracket = (terms: Monomial[]): Expr => ({
  type: 'sum',
  terms: terms.filter((t) => !isZero(t.coef)).map(fromMonomial),
})

/**
 * coefficient·x^power times brackets, e.g. 4x(x + 2) or −(x − 3). A unit
 * coefficient with one bracket is just that bracket's sum.
 */
export function scaled(outer: Monomial, brackets: Expr[]): Expr {
  if (!brackets.length) return fromMonomial(outer)
  const magnitude = abs(outer.coef)
  const factors: Expr[] = [
    ...(isOne(magnitude) ? [] : [num(magnitude)]),
    ...(outer.power ? [fromMonomial({ coef: frac(1), power: outer.power })] : []),
    ...grouped(brackets),
  ]
  const body: Expr = factors.length === 1 ? factors[0] : { type: 'product', factors }
  return outer.coef.n < 0 ? { type: 'neg', arg: body } : body
}

/** A sum of monomials, dropping zeros. */
export const sumOf = (terms: Monomial[]): Expr =>
  sideFrom(terms.filter((t) => !isZero(t.coef)).map(fromMonomial))

/** Like terms merged where the first of them stood: x² + 2x + x + 2 → x² + 3x + 2. */
export function collectMonomials(terms: Monomial[]): Monomial[] {
  const powers = [...new Set(terms.map((t) => t.power))]
  return powers
    .map((power) => ({
      power,
      coef: terms
        .filter((t) => t.power === power)
        .reduce<Fraction>((sum, t) => add(sum, t.coef), frac(0)),
    }))
    .filter((t) => !isZero(t.coef))
}

export const hasLikeTerms = (terms: Monomial[]) =>
  new Set(terms.map((t) => t.power)).size < terms.length

/**
 * Greatest common factor of whole-number terms: the gcd of the coefficients
 * times the lowest power of x. Null for fractional coefficients.
 */
export function commonFactor(terms: Monomial[]): Monomial | null {
  if (!terms.length || !terms.every((t) => isInteger(t.coef))) return null
  return {
    coef: frac(gcdOf(terms.map((t) => t.coef.n))),
    power: Math.min(...terms.map((t) => t.power)),
  }
}

/** The factor two whole-number terms share: 6x² and 4x → 2x. */
export const sharedFactor = (a: Monomial, b: Monomial): Monomial => ({
  coef: frac(gcdOf([a.coef.n, b.coef.n])),
  power: Math.min(a.power, b.power),
})
