/**
 * Splitting a quadratic bracket with rational roots into two linear ones:
 * x² − 4 → (x − 2)(x + 2), x² − 6x + 9 → (x − 3)², 2x² + x − 3 → (x − 1)(2x + 3).
 */
import {
  add,
  div,
  frac,
  gcdOf,
  isInteger,
  isZero,
  neg,
  sqrtExact,
  sub,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import type { Monomial } from '@/infra/math/equation/equation_terms'
import { collectMonomials } from './algebra_terms'
import type { MistakeReason, QuadraticKind } from './algebra_types'

interface Quadratic {
  a: number
  b: number
  c: number
}

/** ax² + bx + c with whole a > 0, c ≠ 0 and nothing in common; null for anything else. */
function quadraticOf(terms: Monomial[]): Quadratic | null {
  const collected = collectMonomials(terms)
  if (collected.some((t) => t.power > 2 || !isInteger(t.coef))) return null
  const coef = (power: number) => collected.find((t) => t.power === power)?.coef.n ?? 0
  const [a, b, c] = [coef(2), coef(1), coef(0)]
  if (a <= 0 || c === 0 || gcdOf([a, b, c]) !== 1) return null
  return { a, b, c }
}

/** The bracket with root p/q: (qx − p). */
const linear = (root: Fraction): Monomial[] => [
  { coef: frac(root.d), power: 1 },
  { coef: frac(-root.n), power: 0 },
]

/**
 * Brackets for two roots, the smaller root (by size) first and a positive one
 * before its negative: (x − 2)(x − 3), (x − 2)(x + 2).
 */
function bracketsFor(r1: Fraction, r2: Fraction): Monomial[][] {
  const size = (r: Fraction) => Math.abs(r.n) / r.d
  const firstIsR1 = size(r1) < size(r2) || (size(r1) === size(r2) && r1.n >= r2.n)
  return firstIsR1 ? [linear(r1), linear(r2)] : [linear(r2), linear(r1)]
}

export interface QuadraticSplit {
  kind: QuadraticKind
  brackets: Monomial[][]
  roots: [Fraction, Fraction]
}

/** The two linear brackets, or null without rational roots. */
export function splitQuadratic(terms: Monomial[]): QuadraticSplit | null {
  const q = quadraticOf(terms)
  const root = q && sqrtExact(frac(q.b * q.b - 4 * q.a * q.c))
  if (!q || !root) return null
  const r1 = div(add(frac(-q.b), root), frac(2 * q.a))
  const r2 = div(sub(frac(-q.b), root), frac(2 * q.a))
  // Gauss: a primitive quadratic's roots p/q multiply back to whole brackets.
  if (r1.d * r2.d !== q.a) return null
  const kind: QuadraticKind =
    q.b === 0 ? 'differenceOfSquares' : isZero(root) ? 'perfectSquare' : 'trinomial'
  return { kind, brackets: bracketsFor(r1, r2), roots: [r1, r2] }
}

/** Whole numbers with this product, the same sign pattern, and a different sum. */
function otherPair(product: number, sum: number): [number, number] | null {
  for (let p = 1; p <= Math.abs(product); p++) {
    if (product % p !== 0) continue
    const q = Math.abs(product / p)
    const pairs: Array<[number, number]> =
      product > 0
        ? [[Math.sign(sum) * p, Math.sign(sum) * q]]
        : [
            [p, -q],
            [-p, q],
          ]
    const other = pairs.find(([x, y]) => x + y !== sum)
    if (other) return other
  }
  return null
}

export interface QuadraticSlip {
  brackets: Monomial[][]
  reason: MistakeReason
}

/** Typical slips when splitting a quadratic bracket. */
export function quadraticMistakes(terms: Monomial[]): QuadraticSlip[] {
  const q = quadraticOf(terms)
  const split = splitQuadratic(terms)
  if (!q || !split) return []
  const [r1, r2] = split.roots
  const reason = split.kind
  // Signs flipped: x² − 6x + 9 → (x + 3)².
  const slips: QuadraticSlip[] = [{ brackets: bracketsFor(neg(r1), neg(r2)), reason }]
  if (split.kind === 'differenceOfSquares') {
    // One bracket twice: x² − 4 → (x − 2)².
    slips.push({ brackets: bracketsFor(r1, r1), reason })
    // The number not square-rooted: x² − 4 → (x − 4)(x + 4).
    if (q.a === 1) slips.push({ brackets: bracketsFor(frac(-q.c), frac(q.c)), reason })
  }
  if (split.kind === 'perfectSquare') {
    // Read as a difference of squares: x² − 6x + 9 → (x − 3)(x + 3).
    slips.push({ brackets: bracketsFor(r1, neg(r1)), reason })
  }
  if (split.kind === 'trinomial' && q.a === 1) {
    // Right product, wrong sum: x² − 5x + 6 → (x − 1)(x − 6).
    const pair = otherPair(r1.n * r2.n, r1.n + r2.n)
    if (pair) slips.push({ brackets: bracketsFor(frac(pair[0]), frac(pair[1])), reason })
  }
  return slips
}
