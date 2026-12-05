/**
 * Exact rational arithmetic for the equation engine, so fractional steps never
 * pick up rounding errors.
 */

/** Reduced fraction n/d with d > 0. */
export interface Fraction {
  n: number
  d: number
}

function gcd(x: number, y: number): number {
  let [p, q] = [Math.abs(x), Math.abs(y)]
  while (q) [p, q] = [q, p % q]
  return p || 1
}

export function frac(n: number, d = 1): Fraction {
  if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) {
    throw new Error(`Invalid fraction ${n}/${d}`)
  }
  const sign = d < 0 ? -1 : 1
  const g = gcd(n, d)
  // `+ 0` normalizes -0 so equality checks stay simple.
  return { n: (sign * n) / g + 0, d: Math.abs(d) / g }
}

/** Parse a typed decimal like "0.25" exactly. */
export function fracFromDecimal(text: string): Fraction {
  const [whole, decimals = ''] = text.split('.')
  const scale = 10 ** decimals.length
  return frac(Number(whole || '0') * scale + Number(decimals || '0'), scale)
}

export const add = (x: Fraction, y: Fraction) => frac(x.n * y.d + y.n * x.d, x.d * y.d)
export const sub = (x: Fraction, y: Fraction) => add(x, neg(y))
export const mul = (x: Fraction, y: Fraction) => frac(x.n * y.n, x.d * y.d)
export const div = (x: Fraction, y: Fraction) => frac(x.n * y.d, x.d * y.n)
export const neg = (x: Fraction) => frac(-x.n, x.d)
export const abs = (x: Fraction) => frac(Math.abs(x.n), x.d)
export const isZero = (x: Fraction) => x.n === 0
export const isOne = (x: Fraction) => x.n === 1 && x.d === 1
export const isInteger = (x: Fraction) => x.d === 1
export const fractionsEqual = (x: Fraction, y: Fraction) => x.n === y.n && x.d === y.d

export function lcm(values: number[]): number {
  return values.reduce((acc, v) => (acc * v) / gcd(acc, v), 1)
}

export function gcdOf(values: number[]): number {
  return values.reduce((acc, v) => gcd(acc, v), 0)
}

/** Exact square root of a non-negative fraction, or null when irrational. */
export function sqrtExact(x: Fraction): Fraction | null {
  if (x.n < 0) return null
  const [n, d] = [Math.sqrt(x.n), Math.sqrt(x.d)]
  return Number.isInteger(n) && Number.isInteger(d) ? frac(n, d) : null
}

/** Integer power; null for a non-integer or negative exponent, or a huge result. */
export function powExact(base: Fraction, exponent: Fraction): Fraction | null {
  if (!isInteger(exponent) || exponent.n < 0 || exponent.n > 12) return null
  let result = frac(1)
  for (let i = 0; i < exponent.n; i++) result = mul(result, base)
  return result
}

export function fractionLatex(x: Fraction): string {
  const sign = x.n < 0 ? '-' : ''
  const magnitude = Math.abs(x.n)
  return x.d === 1 ? `${sign}${magnitude}` : `${sign}\\frac{${magnitude}}{${x.d}}`
}
