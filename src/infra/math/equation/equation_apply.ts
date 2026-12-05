/**
 * Apply one operation to an equation. Each step only rewrites the terms it
 * touches; everything else stays exactly as the author typed it.
 */
import { hasBrackets, openAllBrackets } from '@/infra/math/algebra/algebra_expand'
import { finalForm } from '@/infra/math/algebra/algebra_solver'
import { scaled, splitTerm } from '@/infra/math/algebra/algebra_terms'
import {
  add,
  div,
  frac,
  isInteger,
  isOne,
  isZero,
  mul,
  neg,
  type Fraction,
} from './equation_fraction'
import {
  asMonomial,
  fromMonomial,
  polynomial,
  sideFrom,
  termsOf,
  type Monomial,
} from './equation_terms'
import { exprLatex } from './equation_latex'
import { num, type Equation, type EquationOperation, type Expr } from './equation_types'

const bothSides = (eq: Equation, change: (side: Expr) => Expr): Equation => ({
  left: change(eq.left),
  right: change(eq.right),
})

/** Add a term to a side, merging it into the one like term if there is exactly one. */
function addTerm(side: Expr, term: Monomial): Expr {
  const terms = termsOf(side)
  const likes = terms.flatMap((t, i) => (asMonomial(t)?.power === term.power ? [i] : []))
  if (likes.length !== 1) return sideFrom([...terms, fromMonomial(term)])
  const [index] = likes
  const coef = add(asMonomial(terms[index])!.coef, term.coef)
  const merged = isZero(coef) ? [] : [fromMonomial({ coef, power: term.power })]
  return sideFrom([...terms.slice(0, index), ...merged, ...terms.slice(index + 1)])
}

const constantOf = (e: Expr): Fraction | null => {
  const p = polynomial(e)
  return p && p.length === 1 && !isZero(p[0]) ? p[0] : null
}

/** A bracketed term with its coefficient scaled: 3(x − 2) · 2 → 6(x − 2). */
function scaleBrackets(term: Expr, factor: Fraction): Expr | null {
  const split = splitTerm(term)
  if (!split?.brackets.length) return null
  const outer = { ...split.outer, coef: mul(split.outer.coef, factor) }
  return scaled(
    outer,
    split.brackets.map((terms): Expr => ({ type: 'sum', terms })),
  )
}

/**
 * One term times a number. Fractions cancel against it, (x + 1)/3 · 6 → 2(x + 1),
 * and brackets keep their shape; anything else is wrapped.
 */
function multiplyTerm(term: Expr, factor: Fraction): Expr {
  if (isOne(factor)) return term
  const m = asMonomial(term)
  if (m) return fromMonomial({ coef: mul(m.coef, factor), power: m.power })
  if (term.type === 'neg') return multiplyTerm(term.arg, neg(factor))
  const den = term.type === 'quotient' ? constantOf(term.den) : null
  if (term.type === 'quotient' && den) return multiplyTerm(term.num, div(factor, den))
  return scaleBrackets(term, factor) ?? { type: 'product', factors: [num(factor), term] }
}

/** One term divided by a number: 3(x − 2) ÷ 3 → x − 2; otherwise a fraction. */
function divideTerm(term: Expr, divisor: Fraction): Expr {
  const m = asMonomial(term)
  if (m) return fromMonomial({ coef: div(m.coef, divisor), power: m.power })
  if (term.type === 'neg') return divideTerm(term.arg, neg(divisor))
  const split = splitTerm(term)
  if (split?.brackets.length && isInteger(div(split.outer.coef, divisor))) {
    return scaleBrackets(term, div(frac(1), divisor)) ?? term
  }
  const den = term.type === 'quotient' ? constantOf(term.den) : null
  if (term.type === 'quotient' && den) {
    return { type: 'quotient', num: term.num, den: num(mul(den, divisor)) }
  }
  return { type: 'quotient', num: term, den: num(divisor) }
}

function scaleSide(side: Expr, factor: Fraction, mode: 'multiply' | 'divide'): Expr {
  return sideFrom(
    termsOf(side).map((term) =>
      mode === 'multiply' ? multiplyTerm(term, factor) : divideTerm(term, factor),
    ),
  )
}

/** Combine like terms, keeping the position of each power's first term. */
export function collectSide(side: Expr): Expr {
  const terms = termsOf(side)
  const totals = new Map<number, Fraction>()
  terms.forEach((t) => {
    const m = asMonomial(t)
    if (m) totals.set(m.power, add(totals.get(m.power) ?? frac(0), m.coef))
  })
  const placed = new Set<number>()
  return sideFrom(
    terms.flatMap((t) => {
      const m = asMonomial(t)
      if (!m) return [t]
      if (placed.has(m.power)) return []
      placed.add(m.power)
      const coef = totals.get(m.power)!
      return isZero(coef) ? [] : [fromMonomial({ coef, power: m.power })]
    }),
  )
}

const ADDED_POWER = { add_number: 0, add_x: 1, add_x2: 2 } as const

export const isZeroSide = (side: Expr) => {
  const p = polynomial(side)
  return !!p && p.length === 1 && isZero(p[0])
}

/** The non-zero side fully factored when the other is 0: x² − 4 = 0 → (x − 2)(x + 2) = 0. */
function factorSide(eq: Equation): Equation | null {
  const side = isZeroSide(eq.right) ? 'left' : isZeroSide(eq.left) ? 'right' : null
  const factored = side && finalForm(eq[side], 'factor')
  if (!side || !factored || exprLatex(factored) === exprLatex(eq[side])) return null
  return { ...eq, [side]: factored }
}

/**
 * The next line, or null when the operation is meaningless (÷0, ×1, +0) or
 * splits the line (see applyMove).
 */
export function applyOperation(eq: Equation, op: EquationOperation): Equation | null {
  switch (op.kind) {
    case 'add_number':
    case 'add_x':
    case 'add_x2': {
      if (isZero(op.value)) return null
      const term = { coef: op.value, power: ADDED_POWER[op.kind] }
      return bothSides(eq, (side) => addTerm(side, term))
    }
    case 'multiply':
    case 'divide':
      if (isZero(op.value) || isOne(op.value)) return null
      return bothSides(eq, (side) => scaleSide(side, op.value, op.kind))
    case 'collect':
      return bothSides(eq, collectSide)
    case 'expand':
      return hasBrackets(eq.left) || hasBrackets(eq.right) ? bothSides(eq, openAllBrackets) : null
    case 'factor':
      return factorSide(eq)
    case 'zero_product':
    case 'sqrt':
      return null
  }
}
