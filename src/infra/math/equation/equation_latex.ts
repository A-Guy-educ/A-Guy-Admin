/**
 * LaTeX output for equation lines, operation labels and the substitution check.
 */
import { abs, fractionLatex, isOne, type Fraction } from './equation_fraction'
import { fromMonomial } from './equation_terms'
import {
  num,
  type Equation,
  type EquationOperation,
  type Expr,
  type Letter,
} from './equation_types'

export interface LatexOptions {
  /** Render each unknown as its value in brackets, for the substitution check. */
  values?: Partial<Record<Letter, Fraction>>
  /** The letter of an unmarked unknown (x unless the one unknown is y). */
  letter?: Letter
}

type RenderContext = LatexOptions

/** Leading minus of a term, so sums print `a − b` instead of `a + −b`. */
function splitSign(e: Expr): { negative: boolean; magnitude: Expr } {
  if (e.type === 'neg') return { negative: true, magnitude: e.arg }
  if (e.type === 'num' && e.value.n < 0) return { negative: true, magnitude: num(abs(e.value)) }
  if (e.type === 'product') {
    const [first, ...rest] = e.factors
    if (first.type === 'num' && first.value.n < 0) {
      const magnitude = abs(first.value)
      const factors = isOne(magnitude) ? rest : [num(magnitude), ...rest]
      return {
        negative: true,
        magnitude: factors.length === 1 ? factors[0] : { type: 'product', factors },
      }
    }
  }
  return { negative: false, magnitude: e }
}

const isAtomic = (e: Expr) => e.type === 'var' || (e.type === 'num' && e.value.d === 1)

function wrapped(e: Expr, ctx: RenderContext, when: (e: Expr) => boolean): string {
  const body = render(e, ctx)
  return when(e) ? `\\left(${body}\\right)` : body
}

const isNegativeNumber = (e: Expr) => e.type === 'num' && e.value.n < 0

const needsBracketsInProduct = (e: Expr) =>
  e.type === 'sum' || e.type === 'neg' || isNegativeNumber(e)

function renderProduct(factors: Expr[], ctx: RenderContext): string {
  const [first, second] = factors
  // c·x with a fractional c reads as \frac{x}{2} or \frac{3x}{4}.
  if (
    !ctx.values &&
    factors.length === 2 &&
    first.type === 'num' &&
    first.value.d > 1 &&
    (second.type === 'var' || second.type === 'power')
  ) {
    const sign = first.value.n < 0 ? '-' : ''
    const top = Math.abs(first.value.n)
    return `${sign}\\frac{${top === 1 ? '' : top}${render(second, ctx)}}{${first.value.d}}`
  }
  return factors
    .map((factor, index) => {
      // A leading bracket needs its brackets too: (x + 1)(x + 2), not x + 1(x + 2).
      const body = wrapped(
        factor,
        ctx,
        (f) => f.type === 'sum' || (index > 0 && needsBracketsInProduct(f)),
      )
      const explicit = factor.type === 'num' || (ctx.values && factor.type === 'var')
      return index === 0 ? body : `${explicit ? ' \\cdot ' : ''}${body}`
    })
    .join('')
}

function render(e: Expr, ctx: RenderContext): string {
  switch (e.type) {
    case 'num':
      return fractionLatex(e.value)
    case 'var': {
      const letter = e.letter ?? ctx.letter ?? 'x'
      const value = ctx.values?.[letter]
      return value ? `\\left(${fractionLatex(value)}\\right)` : letter
    }
    case 'neg':
      return `-${wrapped(e.arg, ctx, (a) => a.type === 'sum' || a.type === 'neg' || isNegativeNumber(a))}`
    case 'sum':
      return e.terms
        .map((term, index) => {
          const { negative, magnitude } = splitSign(term)
          const body = wrapped(magnitude, ctx, (m) => m.type === 'sum')
          if (index === 0) return negative ? `-${body}` : body
          return `${negative ? ' - ' : ' + '}${body}`
        })
        .join('')
    case 'product':
      return renderProduct(e.factors, ctx)
    case 'quotient':
      return `\\frac{${render(e.num, ctx)}}{${render(e.den, ctx)}}`
    case 'power':
      return `${wrapped(e.base, ctx, (b) => !isAtomic(b))}^{${render(e.exponent, ctx)}}`
    case 'sqrt':
      return `\\sqrt{${render(e.arg, ctx)}}`
  }
}

export const exprLatexWith = (e: Expr, options: LatexOptions): string => render(e, options)

export const exprLatex = (e: Expr, substitute?: Fraction) =>
  render(e, substitute ? { values: { x: substitute } } : {})

export function equationLatexWith(eq: Equation, options: LatexOptions) {
  return { left: render(eq.left, options), right: render(eq.right, options) }
}

export const equationLatex = (eq: Equation, substitute?: Fraction) =>
  equationLatexWith(eq, substitute ? { values: { x: substitute } } : {})

const signed = (value: Fraction, body: string) => `${value.n < 0 ? '-' : '+'}${body}`
const unknownTerm = (coef: Fraction, power: number, letter: Letter) =>
  exprLatexWith(fromMonomial({ coef: abs(coef), power }), { letter })
const bracketNegative = (value: Fraction) =>
  value.n < 0 ? `\\left(${fractionLatex(value)}\\right)` : fractionLatex(value)

/**
 * LaTeX label for a both-sides operation; null for rewrites and splits, which
 * get a caption. `letter` names the unknown (y in a system's second part).
 */
export function operationLatex(op: EquationOperation, letter: Letter = 'x'): string | null {
  switch (op.kind) {
    case 'add_number':
      return signed(op.value, fractionLatex(abs(op.value)))
    case 'add_x':
      return signed(op.value, unknownTerm(op.value, 1, letter))
    case 'multiply':
      return `\\cdot ${bracketNegative(op.value)}`
    case 'divide':
      return `\\div ${bracketNegative(op.value)}`
    case 'add_x2':
      return signed(op.value, unknownTerm(op.value, 2, letter))
    case 'collect':
    case 'expand':
    case 'factor':
    case 'zero_product':
    case 'sqrt':
      return null
  }
}

export const isRewrite = (op: EquationOperation) => operationLatex(op) === null

/** Stable identity for deduping options and memoizing the solver. */
export function equationKey(eq: Equation): string {
  const { left, right } = equationLatex(eq)
  return `${left}=${right}`
}
