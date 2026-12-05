/**
 * The typed equation of a dynamic block. Blocks saved before free typing only
 * have integer coefficients (`linear`), which are turned into the same text.
 */
import { frac } from './equation_fraction'
import { equationLatex } from './equation_latex'
import { EquationParseError, parseEquation } from './equation_parse'
import { fromMonomial, sideFrom } from './equation_terms'
import type { Equation, Expr } from './equation_types'

interface LegacyLinear {
  a: number
  b: number
  c: number
  d: number
}

export interface DynamicEquationFields {
  source?: string
  linear?: LegacyLinear
}

const legacySide = (coef: number, constant: number): Expr =>
  sideFrom([
    ...(coef ? [fromMonomial({ coef: frac(coef), power: 1 })] : []),
    fromMonomial({ coef: frac(constant), power: 0 }),
  ])

/** `a·x + b = c·x + d` written out as LaTeX. */
export function linearToSource({ a, b, c, d }: LegacyLinear): string {
  const { left, right } = equationLatex({ left: legacySide(a, b), right: legacySide(c, d) })
  return `${left} = ${right}`
}

export function equationSourceOf(block: DynamicEquationFields): string | null {
  if (block.source?.trim()) return block.source
  return block.linear ? linearToSource(block.linear) : null
}

/** The block's starting equation, or null when its text does not parse. */
export function dynamicEquationOf(block: DynamicEquationFields): Equation | null {
  const source = equationSourceOf(block)
  if (!source) return null
  try {
    return parseEquation(source)
  } catch (error) {
    if (error instanceof EquationParseError) return null
    throw error
  }
}
