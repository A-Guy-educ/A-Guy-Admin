/**
 * Parse a typed equation into an expression tree. Accepts the LaTeX MathLive
 * produces (`\frac{x}{2}`, `\left(…\right)`, `\cdot`, `\sqrt{}`) as well as
 * plain typing (`x/2`, `3(x-2)`, `sqrt(x)`, `*`).
 */
import { fracFromDecimal } from './equation_fraction'
import { EquationParseError, tokenize, type Token } from './equation_tokenize'
import { X, Y, num, type Equation, type Expr, type Unknowns } from './equation_types'

export { EquationParseError }

const negate = (e: Expr): Expr => ({ type: 'neg', arg: e })
const productOf = (factors: Expr[]): Expr =>
  factors.length === 1 ? factors[0] : { type: 'product', factors }

function parseTokens(tokens: Token[]): Expr {
  let i = 0
  const peek = () => tokens[i]
  const isOp = (v: string) => peek()?.t === 'op' && (peek() as { v: string }).v === v
  const startsFactor = () => ['num', 'x', 'y', 'open', 'frac', 'sqrt'].includes(peek()?.t ?? '')

  function sum(): Expr {
    const terms = [product()]
    while (isOp('+') || isOp('-')) {
      const minus = isOp('-')
      i++
      const term = product()
      terms.push(minus ? negate(term) : term)
    }
    return terms.length === 1 ? terms[0] : { type: 'sum', terms }
  }

  function product(): Expr {
    let factors = [unary()]
    for (;;) {
      if (isOp('*')) {
        i++
        factors.push(unary())
      } else if (isOp('/')) {
        i++
        factors = [{ type: 'quotient', num: productOf(factors), den: unary() }]
      } else if (startsFactor()) factors.push(power())
      else return productOf(factors)
    }
  }

  function unary(): Expr {
    if (isOp('-')) {
      i++
      return negate(unary())
    }
    if (isOp('+')) i++
    return power()
  }

  function power(): Expr {
    const base = primary()
    if (!isOp('^')) return base
    i++
    return { type: 'power', base, exponent: isOp('-') ? unary() : argument() }
  }

  function group(): Expr {
    i++
    const inner = sum()
    if (peek()?.t !== 'close') throw new EquationParseError('Missing closing bracket')
    i++
    return inner
  }

  /** A `\frac`/`\sqrt`/exponent argument: a braced group or a single symbol. */
  function argument(): Expr {
    const token = peek()
    if (token?.t === 'open') return group()
    if (token?.t === 'num' && token.text.length > 1) {
      // MathLive writes \frac{1}{2} as \frac12: take one digit at a time.
      tokens[i] = { t: 'num', text: token.text.slice(1) }
      return num(fracFromDecimal(token.text[0]))
    }
    return primary()
  }

  function primary(): Expr {
    const token = peek()
    if (!token) throw new EquationParseError('The equation ends too early')
    if (token.t === 'open') return group()
    i++
    if (token.t === 'num') return num(fracFromDecimal(token.text))
    if (token.t === 'x') return X
    if (token.t === 'y') return Y
    if (token.t === 'frac') return { type: 'quotient', num: argument(), den: argument() }
    if (token.t === 'sqrt') return { type: 'sqrt', arg: argument() }
    throw new EquationParseError('Expected a number or x')
  }

  const result = sum()
  if (i < tokens.length) throw new EquationParseError('Unexpected symbol after the expression')
  return result
}

/** `unknowns`: x by default; y alone is read as the engine's x; 'xy' keeps both. */
export function parseEquation(source: string, unknowns: Unknowns = 'x'): Equation {
  const tokens = tokenize(source, unknowns)
  const equals = tokens.flatMap((token, index) =>
    token.t === 'op' && token.v === '=' ? [index] : [],
  )
  if (equals.length !== 1) throw new EquationParseError('Write exactly one "=" sign')
  const [left, right] = [tokens.slice(0, equals[0]), tokens.slice(equals[0] + 1)]
  if (!left.length || !right.length) throw new EquationParseError('Both sides need a value')
  return { left: parseTokens(left), right: parseTokens(right) }
}

/** Parse a typed expression without "=", for the algebra techniques. */
export function parseExpression(source: string, unknowns: Unknowns = 'x'): Expr {
  const tokens = tokenize(source, unknowns)
  if (!tokens.length) throw new EquationParseError('Type an expression')
  if (tokens.some((token) => token.t === 'op' && token.v === '=')) {
    throw new EquationParseError('Type an expression without "="')
  }
  return parseTokens(tokens)
}

export type MoveSymbol = '+' | '-' | '*' | '/'

/** A typed both-sides move split into its leading symbol and the term after it: ÷2, −x, +3x². */
export function parseMove(
  source: string,
  unknowns: Unknowns = 'x',
): { symbol: MoveSymbol; term: Expr } {
  const [first, ...rest] = tokenize(source, unknowns)
  if (first?.t !== 'op' || first.v === '^' || first.v === '=') {
    throw new EquationParseError('Start with +, −, × or ÷')
  }
  if (!rest.length) throw new EquationParseError('Add a number or a term after the sign')
  return { symbol: first.v, term: parseTokens(rest) }
}
