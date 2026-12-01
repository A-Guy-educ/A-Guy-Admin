/**
 * Moves that split one equation into alternatives joined by "or": a product
 * equal to 0 (each factor = 0) and the square root of both sides.
 */
import { splitTerm } from '@/infra/math/algebra/algebra_terms'
import { applyOperation, isZeroSide } from './equation_apply'
import { frac, neg, sqrtExact } from './equation_fraction'
import { exprLatex } from './equation_latex'
import { asMonomial, polynomial } from './equation_terms'
import { X, num, type Equation, type EquationOperation, type Expr } from './equation_types'

/** Which side is literally worth 0, and the other one. */
function zeroAndOther(eq: Equation): { other: Expr; otherOnLeft: boolean } | null {
  if (isZeroSide(eq.right)) return { other: eq.left, otherOnLeft: true }
  if (isZeroSide(eq.left)) return { other: eq.right, otherOnLeft: false }
  return null
}

const equals = (side: Expr, value: Expr, sideOnLeft: boolean): Equation =>
  sideOnLeft ? { left: side, right: value } : { left: value, right: side }

/**
 * x(x − 5) = 0 → x = 0 or x − 5 = 0; (x − 3)² = 0 → x − 3 = 0. Numbers in
 * front drop out. Null unless the side is a product with something to split.
 */
function zeroProduct(eq: Equation): Equation[] | null {
  const zero = zeroAndOther(eq)
  const split = zero && splitTerm(zero.other)
  if (!zero || !split) return null
  const factors: Expr[] = [
    ...(split.outer.power > 0 ? [X] : []),
    ...split.brackets.map((terms): Expr => ({ type: 'sum', terms })),
  ]
  const unique = factors.filter(
    (f, i) => factors.findIndex((g) => exprLatex(g) === exprLatex(f)) === i,
  )
  const branches = unique.map((f) => equals(f, num(frac(0)), zero.otherOnLeft))
  const unchanged = branches.length === 1 && exprLatex(unique[0]) === exprLatex(zero.other)
  return branches.length && !unchanged ? branches : null
}

/** x² or (bracket)², with nothing in front, as the expression being squared. */
function squared(side: Expr): Expr | null {
  const m = asMonomial(side)
  if (m && m.power === 2 && m.coef.n === 1 && m.coef.d === 1) return X
  if (side.type === 'power' && side.base.type === 'sum') {
    const exponent = asMonomial(side.exponent)
    if (exponent?.power === 0 && exponent.coef.n === 2 && exponent.coef.d === 1) return side.base
  }
  return null
}

/** x² = 9 → x = 3 or x = −3; (x − 3)² = 0 → x − 3 = 0. Null without an exact root. */
function squareRoot(eq: Equation): Equation[] | null {
  for (const [side, other, sideOnLeft] of [
    [eq.left, eq.right, true],
    [eq.right, eq.left, false],
  ] as Array<[Expr, Expr, boolean]>) {
    const base = squared(side)
    const value = polynomial(other)
    const root = base && value?.length === 1 ? sqrtExact(value[0]) : null
    if (!base || !root) continue
    if (root.n === 0) return [equals(base, num(root), sideOnLeft)]
    return [equals(base, num(root), sideOnLeft), equals(base, num(neg(root)), sideOnLeft)]
  }
  return null
}

/** The alternatives after a move: one equation for most moves, several for a split. */
export function applyMove(eq: Equation, op: EquationOperation): Equation[] | null {
  if (op.kind === 'zero_product') return zeroProduct(eq)
  if (op.kind === 'sqrt') return squareRoot(eq)
  const after = applyOperation(eq, op)
  return after && [after]
}
