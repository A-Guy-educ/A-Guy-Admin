/**
 * Plain arithmetic for the order-of-operations technique. A line is a tree of
 * two-number operations — 3 + 4 × 2 − 5 is (3 + (4 × 2)) − 5 — printed with
 * only the brackets it needs and with × and ÷ as written in class.
 */
import {
  add,
  div,
  fracFromDecimal,
  fractionLatex,
  isZero,
  mul,
  neg,
  powExact,
  sub,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import { EquationParseError, tokenize, type Token } from '@/infra/math/equation/equation_tokenize'
import { num, type Expr } from '@/infra/math/equation/equation_types'

export type ArithOp = '+' | '-' | '*' | '/' | '^'

export interface Operation {
  op: ArithOp
  left: Expr
  right: Expr
}

/** The operation at the top of a line, or null for a plain number. */
export function operationOf(e: Expr): Operation | null {
  switch (e.type) {
    case 'sum': {
      if (e.terms.length !== 2) return null
      const [left, right] = e.terms
      return right.type === 'neg' ? { op: '-', left, right: right.arg } : { op: '+', left, right }
    }
    case 'product':
      return e.factors.length === 2 ? { op: '*', left: e.factors[0], right: e.factors[1] } : null
    case 'quotient':
      return { op: '/', left: e.num, right: e.den }
    case 'power':
      return { op: '^', left: e.base, right: e.exponent }
    default:
      return null
  }
}

export function operation(op: ArithOp, left: Expr, right: Expr): Expr {
  switch (op) {
    case '+':
      return { type: 'sum', terms: [left, right] }
    case '-':
      return { type: 'sum', terms: [left, { type: 'neg', arg: right }] }
    case '*':
      return { type: 'product', factors: [left, right] }
    case '/':
      return { type: 'quotient', num: left, den: right }
    case '^':
      return { type: 'power', base: left, exponent: right }
  }
}

export const numberOf = (e: Expr): Fraction | null => (e.type === 'num' ? e.value : null)

/** One operation on two numbers, or null when it cannot be done exactly (÷0, odd powers). */
export function compute(op: ArithOp, a: Fraction, b: Fraction): Fraction | null {
  switch (op) {
    case '+':
      return add(a, b)
    case '-':
      return sub(a, b)
    case '*':
      return mul(a, b)
    case '/':
      return isZero(b) ? null : div(a, b)
    case '^':
      return powExact(a, b)
  }
}

export const countOperations = (e: Expr): number => {
  const o = operationOf(e)
  return o ? 1 + countOperations(o.left) + countOperations(o.right) : 0
}

const PRECEDENCE: Record<ArithOp, number> = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 3 }

/** Whether an operand needs brackets under its operation: 2 × (3 + 4), 10 − (3 − 1), (2³)². */
export function needsBrackets(child: Expr, parent: ArithOp, side: 'left' | 'right'): boolean {
  const op = operationOf(child)?.op
  if (!op) return false
  if (PRECEDENCE[op] !== PRECEDENCE[parent]) return PRECEDENCE[op] < PRECEDENCE[parent]
  return parent === '^' ? side === 'left' : side === 'right'
}

// ---------------------------------------------------------------------------
// Tokens: numbers (already signed), + − × ÷ ^, brackets
// ---------------------------------------------------------------------------

export type ArithToken =
  | { t: 'num'; value: Fraction }
  | { t: 'op'; op: ArithOp }
  | { t: 'open' }
  | { t: 'close' }

/** \frac{a}{b} of two numbers as one number; MathLive writes \frac12 for ½. */
function readFraction(raw: Token[], start: number): { value: Fraction; next: number } {
  const args: Fraction[] = []
  let i = start
  let pending = ''
  while (args.length < 2) {
    const token = raw[i]
    const inner = raw[i + 1]
    if (pending) {
      args.push(fracFromDecimal(pending[0]))
      pending = pending.slice(1)
    } else if (token?.t === 'num' && token.text.length > 1 && !token.text.includes('.')) {
      pending = token.text
      i++
    } else if (token?.t === 'num') {
      args.push(fracFromDecimal(token.text))
      i++
    } else if (token?.t === 'open' && inner?.t === 'num' && raw[i + 2]?.t === 'close') {
      args.push(fracFromDecimal(inner.text))
      i += 3
    } else {
      throw new EquationParseError('Write division with ÷ or :')
    }
  }
  if (pending) throw new EquationParseError('Write division with ÷ or :')
  if (isZero(args[1])) throw new EquationParseError('Division by 0')
  return { value: div(args[0], args[1]), next: i }
}

/** 2(3 + 4) and (2 + 3)(4 + 1) mean ×. */
function withImplicitTimes(tokens: ArithToken[]): ArithToken[] {
  return tokens.flatMap((token, i): ArithToken[] => {
    const prev = tokens[i - 1]
    const joins = (prev?.t === 'num' || prev?.t === 'close') && token.t === 'open'
    return joins ? [{ t: 'op', op: '*' }, token] : [token]
  })
}

/** A typed line as tokens. Accepts plain typing (3+4*2, 12:3) and MathLive LaTeX. */
export function lineTokens(source: string): ArithToken[] {
  const raw = tokenize(source)
  const out: ArithToken[] = []
  for (let i = 0; i < raw.length; i++) {
    const token = raw[i]
    if (token.t === 'num') out.push({ t: 'num', value: fracFromDecimal(token.text) })
    else if (token.t === 'open' || token.t === 'close') out.push({ t: token.t })
    else if (token.t === 'op' && token.v !== '=') out.push({ t: 'op', op: token.v })
    else if (token.t === 'frac') {
      const { value, next } = readFraction(raw, i + 1)
      out.push({ t: 'num', value })
      i = next - 1
    } else if (token.t === 'x') throw new EquationParseError('Only numbers here, no x')
    else if (token.t === 'op') throw new EquationParseError('Type the exercise without "="')
    else throw new EquationParseError('Roots are not supported here')
  }
  if (!out.length) throw new EquationParseError('Type an exercise')
  return withImplicitTimes(out)
}

/** Tokens to a tree: brackets, then ^ (right to left), then × ÷, then + − (left to right). */
export function parseTokens(tokens: ArithToken[]): Expr {
  let i = 0
  const isOp = (...ops: ArithOp[]) => {
    const token = tokens[i]
    return token?.t === 'op' && ops.includes(token.op)
  }
  const nextOp = () => (tokens[i++] as { op: ArithOp }).op

  function sum(): Expr {
    let left = product()
    while (isOp('+', '-')) left = operation(nextOp(), left, product())
    return left
  }
  function product(): Expr {
    let left = power()
    while (isOp('*', '/')) left = operation(nextOp(), left, power())
    return left
  }
  function power(): Expr {
    const base = primary()
    if (!isOp('^')) return base
    i++
    return operation('^', base, power())
  }
  function primary(): Expr {
    const token = tokens[i]
    const after = tokens[i + 1]
    if (token?.t === 'num') {
      i++
      return num(token.value)
    }
    if (token?.t === 'op' && token.op === '-' && after?.t === 'num') {
      i += 2
      return num(neg(after.value))
    }
    if (token?.t === 'open') {
      i++
      const inner = sum()
      if (tokens[i]?.t !== 'close') throw new EquationParseError('Missing closing bracket')
      i++
      return inner
    }
    throw new EquationParseError('Expected a number')
  }

  const result = sum()
  if (i < tokens.length) throw new EquationParseError('Unexpected symbol in the exercise')
  return result
}

export const parseArithmetic = (source: string): Expr => parseTokens(lineTokens(source))

/** A tree back to tokens, with the brackets it needs. */
export function flatten(e: Expr): ArithToken[] {
  const o = operationOf(e)
  if (!o) return [{ t: 'num', value: numberOf(e) ?? { n: 0, d: 1 } }]
  const side = (child: Expr, s: 'left' | 'right'): ArithToken[] => {
    const inner = flatten(child)
    return needsBrackets(child, o.op, s) ? [{ t: 'open' }, ...inner, { t: 'close' }] : inner
  }
  return [...side(o.left, 'left'), { t: 'op', op: o.op }, ...side(o.right, 'right')]
}

// ---------------------------------------------------------------------------
// Printing
// ---------------------------------------------------------------------------

interface Style {
  open: string
  close: string
  symbols: Record<Exclude<ArithOp, '^'>, string>
  number: (value: Fraction) => string
  power: (base: string, exponent: string) => string
}

const LATEX: Style = {
  open: '\\left(',
  close: '\\right)',
  symbols: { '+': ' + ', '-': ' - ', '*': ' \\times ', '/': ' \\div ' },
  number: fractionLatex,
  power: (base, exponent) => `${base}^{${exponent}}`,
}

const TEXT: Style = {
  open: '(',
  close: ')',
  symbols: { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' },
  number: (v) => `${v.n < 0 ? '-' : ''}${Math.abs(v.n)}${v.d === 1 ? '' : `/${v.d}`}`,
  power: (base, exponent) => `${base}^${exponent}`,
}

function print(e: Expr, style: Style, leading: boolean): string {
  const o = operationOf(e)
  if (!o) {
    const value = numberOf(e) ?? { n: 0, d: 1 }
    const text = style.number(value)
    return value.n < 0 && !leading ? `${style.open}${text}${style.close}` : text
  }
  const side = (child: Expr, s: 'left' | 'right') => {
    const bracketed = needsBrackets(child, o.op, s)
    const inner = print(child, style, bracketed || (leading && s === 'left'))
    return bracketed ? `${style.open}${inner}${style.close}` : inner
  }
  if (o.op === '^') {
    const base = numberOf(o.left)
    const plainBase = base && base.n >= 0 && base.d === 1
    const baseText = plainBase
      ? style.number(base)
      : `${style.open}${print(o.left, style, true)}${style.close}`
    return style.power(baseText, print(o.right, style, true))
  }
  return side(o.left, 'left') + style.symbols[o.op] + side(o.right, 'right')
}

export const arithmeticLatex = (e: Expr) => print(e, LATEX, true)
export const arithmeticText = (e: Expr) => print(e, TEXT, true)
