/**
 * Factoring: take out a common factor, 6x² + 9x → 3x(2x + 3), and split
 * quadratic brackets, x² − 4 → (x − 2)(x + 2), x² − 6x + 9 → (x − 3)².
 * Finished when no bracket can be factored further.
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
import { HOLE_MONO, hole, wholeLine } from './algebra_hole'
import { quadraticMistakes, splitQuadratic } from './algebra_quadratic'
import type { AlgebraMistake, AlgebraMove, AlgebraRule, MistakeReason } from './algebra_types'

/** A coefficient times one bracket of whole-number terms. */
export interface Factored {
  outer: Monomial
  inner: Monomial[]
}

/** A coefficient times brackets of whole-number terms; a plain sum is one bracket. */
interface ProductView {
  outer: Monomial
  brackets: Monomial[][]
}

function productView(e: Expr): ProductView | null {
  const split = splitTerm(e)
  if (!split?.brackets.length || !isInteger(split.outer.coef)) return null
  const brackets = split.brackets.map(wholeTerms)
  if (!brackets.every((b) => b !== null)) return null
  return { outer: split.outer, brackets: brackets as Monomial[][] }
}

const productExpr = ({ outer, brackets }: ProductView): Expr => scaled(outer, brackets.map(bracket))

/** Bracket j replaced by some brackets, with a new coefficient. */
const replaced = (
  view: ProductView,
  j: number,
  outer: Monomial,
  inner: Monomial[][],
): ProductView => ({
  outer,
  brackets: [...view.brackets.slice(0, j), ...inner, ...view.brackets.slice(j + 1)],
})

/** A bracket nothing more can come out of: no common factor, no quadratic split. */
const isPrime = (b: Monomial[]) => b.length < 2 || (nothingInCommon(b) && !splitQuadratic(b))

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

/** Each bracket factored one step further: a common factor out, or a quadratic split. */
function productMoves(view: ProductView): AlgebraMove[] {
  return view.brackets.flatMap((b, j): AlgebraMove[] => {
    const common = (b.length < 2 ? [] : factorChoices(b)).map((factor): AlgebraMove => {
      const outer = mulMono(view.outer, factor)
      const inner = b.map((t) => divMono(t, factor))
      // What is left in the bracket is the blank: 6x² + 9x → 3x(□).
      const blank = productExpr(replaced(view, j, outer, [[HOLE_MONO]]))
      return {
        result: productExpr(replaced(view, j, outer, [inner])),
        label: { kind: 'factor', factor: exprLatex(fromMonomial(factor)) },
        hole: hole(exprLatex(blank), bracket(inner)),
      }
    })
    const split = splitQuadratic(b)
    const splitResult = split && productExpr(replaced(view, j, view.outer, split.brackets))
    const quadratic: AlgebraMove[] =
      split && splitResult
        ? [{ result: splitResult, label: { kind: split.kind }, hole: wholeLine(splitResult) }]
        : []
    return [...common, ...quadratic]
  })
}

function productMistakes(view: ProductView): AlgebraMistake[] {
  return view.brackets.flatMap((b, j): AlgebraMistake[] => [
    ...takeOutMistakes({ outer: view.outer, inner: b }).map(({ factored, reason }) => ({
      result: productExpr(replaced(view, j, factored.outer, [factored.inner])),
      reason,
    })),
    ...quadraticMistakes(b).map(({ brackets, reason }) => ({
      result: productExpr(replaced(view, j, view.outer, brackets)),
      reason,
    })),
  ])
}

/** Still the plain sum the author typed: coefficient 1, one bracket. */
const isUnfactored = (view: ProductView) => isUnit(view.outer) && view.brackets.length === 1

export const factorRule: AlgebraRule = {
  moves(e) {
    const view = productView(e)
    return view ? productMoves(view) : []
  },

  mistakes(e) {
    const view = productView(e)
    return view ? productMistakes(view) : []
  },

  isDone(e) {
    const view = productView(e)
    return !!view && !isUnfactored(view) && view.brackets.every(isPrime)
  },

  check(e) {
    if (!polynomial(e)) return 'Only whole powers of x up to x⁴ (no roots or x in a denominator)'
    const view = productView(e)
    if (!view) return 'Type a sum of whole-number terms, like 6x + 9'
    if (!productMoves(view).length) {
      return 'Nothing to factor: no common factor, and not a difference of squares or a trinomial with whole roots'
    }
    return null
  },
}
