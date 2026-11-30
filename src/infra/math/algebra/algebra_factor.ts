/**
 * Taking out a common factor: 6x² + 9x → 3x(2x + 3). Finished when the terms
 * inside the bracket have nothing left in common.
 */
import { abs, div, frac, isInteger, isOne, isZero } from '@/infra/math/equation/equation_fraction'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { fromMonomial, polynomial, type Monomial } from '@/infra/math/equation/equation_terms'
import type { Expr } from '@/infra/math/equation/equation_types'
import {
  bracket,
  commonFactor,
  divMono,
  isUnit,
  mulMono,
  negMono,
  scaled,
  splitTerm,
  wholeTerms,
} from './algebra_terms'
import type { AlgebraRule, MistakeReason } from './algebra_types'

/** A coefficient times one bracket of whole-number terms; a plain sum has coefficient 1. */
export interface Factored {
  outer: Monomial
  inner: Monomial[]
}

export function factoredView(e: Expr): Factored | null {
  const split = splitTerm(e)
  if (!split || split.brackets.length !== 1 || !isInteger(split.outer.coef)) return null
  const inner = wholeTerms(split.brackets[0])
  return inner && inner.length >= 2 ? { outer: split.outer, inner } : null
}

export const factoredExpr = ({ outer, inner }: Factored): Expr => scaled(outer, [bracket(inner)])

export const takeOut = (f: Factored, factor: Monomial): Factored => ({
  outer: mulMono(f.outer, factor),
  inner: f.inner.map((t) => divMono(t, factor)),
})

/** Whether the terms share no factor but 1 (whole numbers, no common x). */
export function nothingInCommon(terms: Monomial[]): boolean {
  const gcf = commonFactor(terms)
  return !!gcf && isUnit(gcf)
}

function smallestPrime(n: number): number {
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return d
  return n
}

/**
 * Factors worth offering: the greatest first (negative when the first term is,
 * so −5x − 10 → −5(x + 2)), then partial ones (the number alone, x alone, a
 * prime).
 */
export function factorChoices(inner: Monomial[]): Monomial[] {
  const gcf = commonFactor(inner)
  if (!gcf || isUnit(gcf)) return []
  const g = gcf.coef.n
  const prime = smallestPrime(g)
  const candidates: Monomial[] = [
    ...(inner[0].coef.n < 0 ? [negMono(gcf), gcf] : [gcf]),
    ...(g > 1 && gcf.power > 0
      ? [
          { ...gcf, power: 0 },
          { coef: frac(1), power: gcf.power },
        ]
      : []),
    ...(prime < g ? [{ coef: frac(prime), power: gcf.power }] : []),
  ]
  return candidates.filter(
    (c, i) =>
      !isUnit(c) && candidates.findIndex((o) => o.coef.n === c.coef.n && o.power === c.power) === i,
  )
}

export interface FactorSlip {
  factored: Factored
  reason: MistakeReason
}

/** Typical slips when taking the greatest common factor out of a bracket. */
export function takeOutMistakes(f: Factored): FactorSlip[] {
  const gcf = commonFactor(f.inner)
  if (!gcf || isUnit(gcf)) return []
  const outer = mulMono(f.outer, gcf)
  const divided = f.inner.map((t) => divMono(t, gcf))
  const slips: FactorSlip[] = [
    // Only the first term divided: 6x + 9 → 3(2x + 9).
    { factored: { outer, inner: [divided[0], ...f.inner.slice(1)] }, reason: 'divideEveryTerm' },
  ]
  // The term equal to the factor vanished instead of leaving 1: x² + x → x(x).
  const kept = divided.filter((t) => !(t.power === 0 && isOne(abs(t.coef))))
  if (kept.length && kept.length < divided.length) {
    slips.push({ factored: { outer, inner: kept }, reason: 'oneLeft' })
  }
  // Subtracted instead of divided: 6x + 9 → 3(3x + 6).
  const subtracted = f.inner.map((t) => ({
    coef: frac(Math.sign(t.coef.n) * (Math.abs(t.coef.n) - gcf.coef.n)),
    power: t.power,
  }))
  if (gcf.coef.n > 1 && gcf.power === 0 && !subtracted.some((t) => isZero(t.coef))) {
    slips.push({ factored: { outer, inner: subtracted }, reason: 'divide' })
  }
  // Powers of x left as they were: 4x² + 8x → 4x(x² + 2x).
  if (gcf.power > 0) {
    const powersKept = f.inner.map((t) => ({ coef: div(t.coef, gcf.coef), power: t.power }))
    slips.push({ factored: { outer, inner: powersKept }, reason: 'divide' })
  }
  return slips
}

export const factorRule: AlgebraRule = {
  moves(e) {
    const f = factoredView(e)
    if (!f) return []
    return factorChoices(f.inner).map((factor) => ({
      result: factoredExpr(takeOut(f, factor)),
      label: { kind: 'factor', factor: exprLatex(fromMonomial(factor)) },
    }))
  },

  mistakes(e) {
    const f = factoredView(e)
    if (!f) return []
    return takeOutMistakes(f).map(({ factored, reason }) => ({
      result: factoredExpr(factored),
      reason,
    }))
  },

  isDone(e) {
    const f = factoredView(e)
    return !!f && !isUnit(f.outer) && nothingInCommon(f.inner)
  },

  check(e) {
    if (!polynomial(e)) return 'Only whole powers of x up to x⁴ (no roots or x in a denominator)'
    const f = factoredView(e)
    if (!f) return 'Type a sum of whole-number terms, like 6x + 9'
    if (!factorChoices(f.inner).length) return 'These terms have no common factor'
    return null
  },
}
