/**
 * Reducing an algebraic fraction: factor the numerator and denominator (common
 * factors, difference of squares, trinomials), then cancel what they share.
 * Finished when the two have no common factor left.
 */
import { div, frac, gcdOf, isZero, mul, sub } from '@/infra/math/equation/equation_fraction'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import {
  fromMonomial,
  polynomial,
  type Monomial,
  type Polynomial,
} from '@/infra/math/equation/equation_terms'
import { num, type Expr } from '@/infra/math/equation/equation_types'
import { takeOutMistakes } from './algebra_factor'
import { HOLE_MONO, hole, wholeLine, type Hole } from './algebra_hole'
import { quadraticMistakes, splitQuadratic } from './algebra_quadratic'
import {
  bracket,
  collectMonomials,
  commonFactor,
  divMono,
  isUnit,
  mulMono,
  negMono,
  scaled,
  sharedFactor,
  splitTerm,
  UNIT,
  wholeTerms,
} from './algebra_terms'
import type { AlgebraMistake, AlgebraMove, AlgebraRule } from './algebra_types'

/** Numerator or denominator: a coefficient times brackets of whole-number terms. */
interface Part {
  outer: Monomial
  brackets: Monomial[][]
}

interface FractionView {
  top: Part
  bottom: Part
}

type PartName = keyof FractionView

const PARTS: PartName[] = ['top', 'bottom']
const UNIT_PART: Part = { outer: UNIT, brackets: [] }

function partView(e: Expr): Part | null {
  const split = splitTerm(e)
  if (!split || split.outer.coef.d !== 1 || isZero(split.outer.coef)) return null
  const brackets = split.brackets.map(wholeTerms)
  return brackets.every((b) => b !== null)
    ? { outer: split.outer, brackets: brackets as Monomial[][] }
    : null
}

function fractionView(e: Expr): FractionView | null {
  if (e.type !== 'quotient') {
    const top = partView(e)
    return top && { top, bottom: UNIT_PART }
  }
  const [top, bottom] = [partView(e.num), partView(e.den)]
  return top && bottom ? { top, bottom } : null
}

const partExpr = (p: Part) => scaled(p.outer, p.brackets.map(bracket))
const isUnitPart = (p: Part) => isUnit(p.outer) && !p.brackets.length

/** The fraction written out: a negative denominator's minus moves up, a denominator of 1 goes. */
function fractionExpr({ top, bottom }: FractionView): Expr {
  const flip = bottom.outer.coef.n < 0
  const [t, b] = flip
    ? [
        { ...top, outer: negMono(top.outer) },
        { ...bottom, outer: negMono(bottom.outer) },
      ]
    : [top, bottom]
  return isUnitPart(b) ? partExpr(t) : { type: 'quotient', num: partExpr(t), den: partExpr(b) }
}

/** Same terms in any order: x + 2 and 2 + x match. */
const bracketKey = (terms: Monomial[]) =>
  collectMonomials(terms)
    .map((t) => `${t.coef.n}/${t.coef.d}x${t.power}`)
    .sort()
    .join(',')

/** `brackets` minus one copy of each of `removed`. */
function withoutBrackets(brackets: Monomial[][], removed: Monomial[][]): Monomial[][] {
  return removed.reduce((left, r) => {
    const i = left.findIndex((b) => bracketKey(b) === bracketKey(r))
    return i < 0 ? left : left.filter((_, k) => k !== i)
  }, brackets)
}

/** What the numerator and denominator share as they are written now. */
function commonOf({ top, bottom }: FractionView): Part {
  const { shared } = top.brackets.reduce(
    (acc, b) => {
      const i = acc.left.findIndex((o) => bracketKey(o) === bracketKey(b))
      if (i < 0) return acc
      return { left: acc.left.filter((_, k) => k !== i), shared: [...acc.shared, b] }
    },
    { left: bottom.brackets, shared: [] as Monomial[][] },
  )
  return { outer: sharedFactor(top.outer, bottom.outer), brackets: shared }
}

const cancel = (view: FractionView, common: Part): FractionView => ({
  top: {
    outer: divMono(view.top.outer, common.outer),
    brackets: withoutBrackets(view.top.brackets, common.brackets),
  },
  bottom: {
    outer: divMono(view.bottom.outer, common.outer),
    brackets: withoutBrackets(view.bottom.brackets, common.brackets),
  },
})

/** The whole common factor first, then its pieces alone when there are several. */
function cancelChoices(common: Part): Part[] {
  const pieces: Part[] = [
    ...(isUnit(common.outer) ? [] : [{ outer: common.outer, brackets: [] }]),
    ...common.brackets.map((b) => ({ outer: UNIT, brackets: [b] })),
  ]
  return pieces.length > 1 ? [common, ...pieces] : pieces
}

const factorLatex = (e: Expr) =>
  e.type === 'sum' ? `\\left(${exprLatex(e)}\\right)` : exprLatex(e)

const otherPart = (name: PartName): PartName => (name === 'top' ? 'bottom' : 'top')

/**
 * The factor to take out of a bracket: its greatest common factor, or −1 when
 * the other part has the same bracket with opposite signs, (2 − x) = −(x − 2).
 */
function bracketFactor(view: FractionView, name: PartName, b: Monomial[]): Monomial | null {
  const gcf = commonFactor(b)
  if (gcf && !isUnit(gcf)) return gcf
  const other = view[otherPart(name)].brackets.map(bracketKey)
  const flips = other.includes(bracketKey(b.map(negMono))) && !other.includes(bracketKey(b))
  // Flip the one whose highest power is negative, so (x − 2) stays as it is.
  const lead = b.reduce((hi, t) => (t.power > hi.power ? t : hi))
  return flips && lead.coef.n < 0 ? { coef: frac(-1), power: 0 } : null
}

interface BracketFactoring {
  name: PartName
  index: number
  factor: Monomial
  /** The bracket after taking the factor out, in the other part's term order when they match. */
  inner: Monomial[]
}

function bracketFactorings(view: FractionView): BracketFactoring[] {
  return PARTS.flatMap((name) =>
    view[name].brackets.flatMap((b, index) => {
      const factor = bracketFactor(view, name, b)
      if (!factor) return []
      const divided = b.map((t) => divMono(t, factor))
      const twin = view[otherPart(name)].brackets.find((o) => bracketKey(o) === bracketKey(divided))
      return [{ name, index, factor, inner: twin ?? divided }]
    }),
  )
}

const withBracket = (view: FractionView, f: BracketFactoring, inner: Monomial[]) => {
  const part = view[f.name]
  const next: Part = {
    outer: mulMono(part.outer, f.factor),
    brackets: part.brackets.map((x, k) => (k === f.index ? inner : x)),
  }
  return fractionExpr({ ...view, [f.name]: next })
}

/** The rewritten numerator or denominator is the blank: (2x + 4)/6 → □/6. */
function partHole(view: FractionView, name: PartName, result: Expr): Hole {
  const blank = fractionExpr({ ...view, [name]: { outer: HOLE_MONO, brackets: [] } })
  const written = fractionView(result)
  return written ? hole(exprLatex(blank), partExpr(written[name])) : wholeLine(result)
}

const factorMoves = (view: FractionView): AlgebraMove[] =>
  bracketFactorings(view).map((f) => {
    const result = withBracket(view, f, f.inner)
    return {
      result,
      label: {
        kind: f.name === 'top' ? 'factorNumerator' : 'factorDenominator',
        factor: exprLatex(fromMonomial(f.factor)),
      },
      hole: partHole(view, f.name, result),
    }
  })

/** Bracket j of one part replaced by several: a quadratic split in place. */
function withBrackets(view: FractionView, name: PartName, j: number, inner: Monomial[][]) {
  const part = view[name]
  const brackets = [...part.brackets.slice(0, j), ...inner, ...part.brackets.slice(j + 1)]
  return fractionExpr({ ...view, [name]: { outer: part.outer, brackets } })
}

/** Quadratic brackets split: (x² − 4)/(x − 2) → (x − 2)(x + 2)/(x − 2). */
const splitMoves = (view: FractionView): AlgebraMove[] =>
  PARTS.flatMap((name) =>
    view[name].brackets.flatMap((b, j): AlgebraMove[] => {
      const split = splitQuadratic(b)
      if (!split) return []
      const result = withBrackets(view, name, j, split.brackets)
      return [{ result, label: { kind: split.kind }, hole: partHole(view, name, result) }]
    }),
  )

const splitSlips = (view: FractionView): AlgebraMistake[] =>
  PARTS.flatMap((name) =>
    view[name].brackets.flatMap((b, j) =>
      quadraticMistakes(b).map(({ brackets, reason }) => ({
        result: withBrackets(view, name, j, brackets),
        reason,
      })),
    ),
  )

/** Taking out −1 but changing only one sign: (2 − x) → −(x + 2). */
const flipSlips = (view: FractionView): AlgebraMistake[] =>
  bracketFactorings(view)
    .filter((f) => f.factor.coef.n === -1 && f.factor.power === 0)
    .map((f) => ({
      result: withBracket(view, f, [...f.inner.slice(0, -1), negMono(f.inner[f.inner.length - 1])]),
      reason: 'sign',
    }))

/**
 * Cancelling a term of a sum instead of a factor: (2x + 4)/2 → x + 4,
 * (x + 2)/x → 3.
 */
function cancelTermSlip(view: FractionView, name: PartName): AlgebraMistake[] {
  const other = otherPart(name)
  const [part, against] = [view[name], view[other]]
  if (!isUnit(part.outer) || part.brackets.length !== 1 || isUnit(against.outer)) return []
  const terms = part.brackets[0]
  const i = terms.findIndex((t) => !isUnit(sharedFactor(t, against.outer)))
  if (i < 0) return []
  const shared = sharedFactor(terms[i], against.outer)
  const left = collectMonomials(terms.map((t, k) => (k === i ? divMono(t, shared) : t)))
  const slipped: Part =
    left.length > 1
      ? { outer: UNIT, brackets: [left] }
      : { outer: left[0] ?? { coef: frac(0), power: 0 }, brackets: [] }
  const reduced: Part = { ...against, outer: divMono(against.outer, shared) }
  return [
    {
      result: fractionExpr({ ...view, [name]: slipped, [other]: reduced } as FractionView),
      reason: 'cancelFactors',
    },
  ]
}

const trim = (p: Polynomial): Polynomial => {
  const last = p.reduce((at, c, k) => (isZero(c) ? at : k), -1)
  return last < 0 ? [frac(0)] : p.slice(0, last + 1)
}

const degreeOf = (p: Polynomial) => {
  const t = trim(p)
  return t.length === 1 && isZero(t[0]) ? -1 : t.length - 1
}

function remainder(p: Polynomial, q: Polynomial): Polynomial {
  const dq = degreeOf(q)
  let r = trim(p)
  while (degreeOf(r) >= dq) {
    const shift = degreeOf(r) - dq
    const factor = div(r[r.length - 1], q[dq])
    r = trim(
      r.map((c, k) => (k >= shift && k - shift <= dq ? sub(c, mul(factor, q[k - shift])) : c)),
    )
  }
  return r
}

/** Degree of the greatest common divisor of two polynomials (Euclid). */
function gcdDegree(p: Polynomial, q: Polynomial): number {
  let [a, b] = [trim(p), trim(q)]
  while (degreeOf(b) >= 0) [a, b] = [b, remainder(a, b)]
  return degreeOf(a)
}

function isReduced(view: FractionView): boolean {
  if (isUnitPart(view.bottom)) return true
  const [p, q] = [polynomial(partExpr(view.top)), polynomial(partExpr(view.bottom))]
  if (!p || !q) return false
  const content = gcdOf([...p, ...q].filter((c) => !isZero(c)).map((c) => c.n))
  return content === 1 && gcdDegree(p, q) === 0
}

export const reduceRule: AlgebraRule = {
  moves(e) {
    const view = fractionView(e)
    if (!view) return []
    const common = commonOf(view)
    const cancels = cancelChoices(common).map((c): AlgebraMove => {
      const result = fractionExpr(cancel(view, c))
      return {
        result,
        label: { kind: 'cancel', factor: factorLatex(partExpr(c)) },
        hole: wholeLine(result),
      }
    })
    return [...cancels, ...factorMoves(view), ...splitMoves(view)]
  },

  mistakes(e) {
    const view = fractionView(e)
    if (!view) return []
    const factorSlips = PARTS.flatMap((name) =>
      view[name].brackets.flatMap((b, j) =>
        takeOutMistakes({ outer: view[name].outer, inner: b }).map(({ factored, reason }) => {
          const part: Part = {
            outer: factored.outer,
            brackets: view[name].brackets.map((x, k) => (k === j ? factored.inner : x)),
          }
          return { result: fractionExpr({ ...view, [name]: part }), reason }
        }),
      ),
    )
    const common = commonOf(view)
    const cancelSlips: AlgebraMistake[] = []
    if (cancelChoices(common).length) {
      const cancelled = cancel(view, common)
      // Cancelled on top only: 2(x + 2)/4 → (x + 2)/4.
      cancelSlips.push({
        result: fractionExpr({ top: cancelled.top, bottom: view.bottom }),
        reason: 'cancelBoth',
      })
      // The cancelled factor left 0: (x + 2)/(3(x + 2)) → 0.
      if (isUnitPart(cancelled.top) && !isUnitPart(cancelled.bottom)) {
        cancelSlips.push({ result: num(frac(0)), reason: 'cancelLeavesOne' })
      }
    }
    return [
      ...PARTS.flatMap((name) => cancelTermSlip(view, name)),
      ...cancelSlips,
      ...factorSlips,
      ...flipSlips(view),
      ...splitSlips(view),
    ]
  },

  isDone(e) {
    const view = fractionView(e)
    return !!view && isReduced(view)
  },

  check(e) {
    if (e.type !== 'quotient') return 'Type a fraction, like (2x + 4)/6'
    const view = fractionView(e)
    const [p, q] = [polynomial(e.num), polynomial(e.den)]
    if (!view || !p || !q) {
      return 'Use whole-number terms and powers of x up to x⁴ above and below the bar'
    }
    if (degreeOf(q) < 0) return 'The denominator cannot be 0'
    if (degreeOf(p) < 0) return 'The numerator is 0, so there is nothing to reduce'
    if (isReduced(view)) return 'Nothing to cancel: the fraction is already reduced'
    return null
  },
}
