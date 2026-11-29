/**
 * Apply one operation to an equation. Each step only rewrites the terms it
 * touches; everything else stays exactly as the author typed it.
 */
import { add, div, frac, isOne, isZero, mul, type Fraction } from './equation_fraction'
import { asMonomial, fromMonomial, sideFrom, termsOf, type Monomial } from './equation_terms'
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

/** Multiply every term; terms that are not a single c·xⁿ get wrapped instead. */
function scaleSide(side: Expr, factor: Fraction, mode: 'multiply' | 'divide'): Expr {
  return sideFrom(
    termsOf(side).map((term): Expr => {
      const m = asMonomial(term)
      if (m) {
        const coef = mode === 'multiply' ? mul(m.coef, factor) : div(m.coef, factor)
        return fromMonomial({ coef, power: m.power })
      }
      return mode === 'multiply'
        ? { type: 'product', factors: [num(factor), term] }
        : { type: 'quotient', num: term, den: num(factor) }
    }),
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

/** The next line, or null when the operation is meaningless (÷0, ×1, +0). */
export function applyOperation(eq: Equation, op: EquationOperation): Equation | null {
  switch (op.kind) {
    case 'add_number':
    case 'add_x': {
      if (isZero(op.value)) return null
      const term = { coef: op.value, power: op.kind === 'add_x' ? 1 : 0 }
      return bothSides(eq, (side) => addTerm(side, term))
    }
    case 'multiply':
    case 'divide':
      if (isZero(op.value) || isOne(op.value)) return null
      return bothSides(eq, (side) => scaleSide(side, op.value, op.kind))
    case 'collect':
      return bothSides(eq, collectSide)
  }
}

export function applyOperations(
  eq: Equation,
  operations: readonly EquationOperation[],
): Equation | null {
  return operations.reduce<Equation | null>((acc, op) => acc && applyOperation(acc, op), eq)
}
