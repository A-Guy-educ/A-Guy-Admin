/**
 * The typed equations of a system block, and the pair as LaTeX under one brace.
 */
import { equationLatex } from '@/infra/math/equation/equation_latex'
import { EquationParseError, parseEquation } from '@/infra/math/equation/equation_parse'
import type { Pair, SystemMethod } from './system_types'

export interface SystemFields {
  source?: string
  secondSource?: string
  /** The method the author set; without one the student picks. */
  systemMethod?: SystemMethod
}

export function systemSourcesOf(block: SystemFields): [string, string] | null {
  const [first, second] = [block.source?.trim(), block.secondSource?.trim()]
  return first && second ? [first, second] : null
}

/** The block's pair, or null when an equation is missing or does not parse. */
export function systemPairOf(block: SystemFields): Pair | null {
  const sources = systemSourcesOf(block)
  if (!sources) return null
  try {
    return [parseEquation(sources[0], 'xy'), parseEquation(sources[1], 'xy')]
  } catch (error) {
    if (error instanceof EquationParseError) return null
    throw error
  }
}

/** Both equations under one brace, numbered (1) and (2) unless asked not to. */
export function pairLatex(pair: Pair, numbered = true): string {
  const rows = pair.map((eq, index) => {
    const { left, right } = equationLatex(eq)
    return numbered ? `${left} = ${right} & (${index + 1})` : `${left} = ${right}`
  })
  return `\\begin{cases} ${rows.join(' \\\\ ')} \\end{cases}`
}
