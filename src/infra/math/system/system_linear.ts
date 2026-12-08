/**
 * Linear views of expressions in x and y (a·x + b·y + c), equations as
 * a·x + b·y = c, and building sides back from them. Also the bridge between
 * the system's marked y and the equation engine's one unmarked unknown.
 */
import {
  add,
  div,
  frac,
  fractionsEqual,
  isOne,
  isZero,
  mul,
  powExact,
  sqrtExact,
  sub,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import { fromMonomial, sideFrom } from '@/infra/math/equation/equation_terms'
import { X, Y, type Equation, type Expr, type Letter } from '@/infra/math/equation/equation_types'
import { LETTERS } from './system_types'

/** a·x + b·y + c. For an equation (see `standardOf`), c is the right side: a·x + b·y = c. */
export interface Linear {
  x: Fraction
  y: Fraction
  c: Fraction
}

const ZERO = frac(0)
const constant = (c: Fraction): Linear => ({ x: ZERO, y: ZERO, c })
export const isConstant = (l: Linear) => isZero(l.x) && isZero(l.y)

export const plusLinear = (p: Linear, q: Linear): Linear => ({
  x: add(p.x, q.x),
  y: add(p.y, q.y),
  c: add(p.c, q.c),
})

export const scaleLinear = (p: Linear, k: Fraction): Linear => ({
  x: mul(p.x, k),
  y: mul(p.y, k),
  c: mul(p.c, k),
})

const times = (p: Linear, q: Linear): Linear | null => {
  if (isConstant(p)) return scaleLinear(q, p.c)
  return isConstant(q) ? scaleLinear(p, q.c) : null
}

/** a·x + b·y + c, or null when not linear (x², xy, a letter in a denominator or a root). */
export function linearOf(e: Expr): Linear | null {
  switch (e.type) {
    case 'num':
      return constant(e.value)
    case 'var':
      return { x: frac(e.letter ? 0 : 1), y: frac(e.letter ? 1 : 0), c: ZERO }
    case 'neg': {
      const l = linearOf(e.arg)
      return l && scaleLinear(l, frac(-1))
    }
    case 'sum':
      return e.terms.reduce<Linear | null>((acc, t) => {
        const l = linearOf(t)
        return acc && l && plusLinear(acc, l)
      }, constant(ZERO))
    case 'product':
      return e.factors.reduce<Linear | null>(
        (acc, f) => {
          const l = linearOf(f)
          return acc && l && times(acc, l)
        },
        constant(frac(1)),
      )
    case 'quotient': {
      const [top, den] = [linearOf(e.num), linearOf(e.den)]
      if (!top || !den || !isConstant(den) || isZero(den.c)) return null
      return scaleLinear(top, div(frac(1), den.c))
    }
    case 'power': {
      const [base, exponent] = [linearOf(e.base), linearOf(e.exponent)]
      if (!base || !exponent || !isConstant(exponent)) return null
      if (!isConstant(base)) return isOne(exponent.c) ? base : null
      const value = powExact(base.c, exponent.c)
      return value && constant(value)
    }
    case 'sqrt': {
      const l = linearOf(e.arg)
      const root = l && isConstant(l) ? sqrtExact(l.c) : null
      return root && constant(root)
    }
  }
}

/** The equation as a·x + b·y = c, or null when it is not linear. */
export function standardOf(eq: Equation): Linear | null {
  const [left, right] = [linearOf(eq.left), linearOf(eq.right)]
  return (
    left && right && { x: sub(left.x, right.x), y: sub(left.y, right.y), c: sub(right.c, left.c) }
  )
}

export const sameLinear = (p: Linear, q: Linear) =>
  fractionsEqual(p.x, q.x) && fractionsEqual(p.y, q.y) && fractionsEqual(p.c, q.c)

/** Whether two expressions are the same linear expression in x and y. */
export function sameValue(a: Expr, b: Expr): boolean {
  const [p, q] = [linearOf(a), linearOf(b)]
  return !!p && !!q && sameLinear(p, q)
}

/** Whether two equations have the same sides by value, either way round. */
export const sameEquation = (a: Equation, b: Equation) =>
  (sameValue(a.left, b.left) && sameValue(a.right, b.right)) ||
  (sameValue(a.left, b.right) && sameValue(a.right, b.left))

export const otherLetter = (letter: Letter): Letter => (letter === 'x' ? 'y' : 'x')

type VarExpr = Extract<Expr, { type: 'var' }>

export const letterOf = (v: VarExpr): Letter => v.letter ?? 'x'

/** The expression with every letter replaced. */
export function mapLetters(e: Expr, replace: (v: VarExpr) => Expr): Expr {
  const map = (inner: Expr) => mapLetters(inner, replace)
  switch (e.type) {
    case 'num':
      return e
    case 'var':
      return replace(e)
    case 'neg':
    case 'sqrt':
      return { ...e, arg: map(e.arg) }
    case 'sum':
      return { ...e, terms: e.terms.map(map) }
    case 'product':
      return { ...e, factors: e.factors.map(map) }
    case 'quotient':
      return { ...e, num: map(e.num), den: map(e.den) }
    case 'power':
      return { ...e, base: map(e.base), exponent: map(e.exponent) }
  }
}

/** Whether the letter is written anywhere, even if it cancels. */
export function hasLetter(e: Expr, letter: Letter): boolean {
  const has = (inner: Expr) => hasLetter(inner, letter)
  switch (e.type) {
    case 'num':
      return false
    case 'var':
      return letterOf(e) === letter
    case 'neg':
    case 'sqrt':
      return has(e.arg)
    case 'sum':
      return e.terms.some(has)
    case 'product':
      return e.factors.some(has)
    case 'quotient':
      return has(e.num) || has(e.den)
    case 'power':
      return has(e.base) || has(e.exponent)
  }
}

export const equationHas = (eq: Equation, letter: Letter) =>
  hasLetter(eq.left, letter) || hasLetter(eq.right, letter)

/** The letters written in the equation. */
export const lettersIn = (eq: Equation): Letter[] => LETTERS.filter((l) => equationHas(eq, l))

export const replaceLetter = (e: Expr, letter: Letter, by: Expr): Expr =>
  mapLetters(e, (v) => (letterOf(v) === letter ? by : v))

export const letterExpr = (letter: Letter): Expr => (letter === 'y' ? Y : X)

/** The equation with its one letter as the engine's unmarked unknown. */
export const asUnknown = (eq: Equation): Equation => ({
  left: mapLetters(eq.left, () => X),
  right: mapLetters(eq.right, () => X),
})

/** coef·letter, or the number alone without a letter. */
export function termOf(coef: Fraction, letter: Letter | null): Expr {
  const term = fromMonomial({ coef, power: letter ? 1 : 0 })
  return letter === 'y' ? mapLetters(term, () => Y) : term
}

/** A side from coefficient–letter parts, in order, leaving out zeros. */
export const sideOfParts = (parts: Array<[Fraction, Letter | null]>): Expr =>
  sideFrom(parts.filter(([coef]) => !isZero(coef)).map(([coef, letter]) => termOf(coef, letter)))

/** a·x + b·y + c as a side, x first. */
export const linearSide = (l: Linear): Expr =>
  sideOfParts([
    [l.x, 'x'],
    [l.y, 'y'],
    [l.c, null],
  ])
