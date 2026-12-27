/**
 * Checking a filled-in blank. Text matches ignoring case and spacing, numbers
 * match by value (0.5 = 1/2, 20% = 20), and expressions match term by term in
 * any order (3 + 2x = 2x + 3). A choice blank must be its right choice.
 */
import {
  div,
  fracFromDecimal,
  fractionsEqual,
  isZero,
  neg,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { EquationParseError, parseExpression } from '@/infra/math/equation/equation_parse'
import { termsOf } from '@/infra/math/equation/equation_terms'

/** One blank of a fill-in question; the i-th blank answers the i-th ___ of the prompt. */
export interface FillBlank {
  /** Any of these is right. For a choice blank, the right choice. */
  acceptedAnswers: string[]
  /** When set, the student picks one of these instead of typing. */
  choices?: string[]
}

export const isChoiceBlank = (blank: FillBlank) => !!blank.choices?.length

const clean = (text: string) =>
  text
    .normalize('NFKC')
    .replace(/[−–]/g, '-')
    .replace(/⁄/g, '/')
    .replace(/^\$+|\$+$/g, '')
    .trim()
    .toLowerCase()

const squeeze = (text: string) => clean(text).replace(/\s+/g, '')

const DIGITS = String.raw`\d{1,12}(?:\.\d{1,8})?`
const NUMBER = new RegExp(String.raw`^([-+]?)(${DIGITS})(?:/(${DIGITS}))?%?$`)
const LATEX_FRACTION = new RegExp(String.raw`^([-+]?)\\[dt]?frac\{(${DIGITS})\}\{(${DIGITS})\}$`)

/** A typed number (12, -0.5, 3/4, \frac{3}{4}, 1,000, 20%), or null. */
export function plainNumber(text: string): Fraction | null {
  const s = squeeze(text).replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
  const match = s.match(NUMBER) ?? s.match(LATEX_FRACTION)
  if (!match) return null
  const [, sign, top, bottom] = match
  const denominator = bottom ? fracFromDecimal(bottom) : null
  if (denominator && isZero(denominator)) return null
  const value = denominator ? div(fracFromDecimal(top), denominator) : fracFromDecimal(top)
  return sign === '-' ? neg(value) : value
}

/** An expression's terms in a fixed order, or null when it is not an expression. */
function termKey(text: string): string | null {
  try {
    return termsOf(parseExpression(clean(text)))
      .map((term) => exprLatex(term))
      .sort()
      .join('|')
  } catch (error) {
    if (error instanceof EquationParseError) return null
    throw error
  }
}

function sameAnswer(typed: string, accepted: string): boolean {
  if (squeeze(typed) === squeeze(accepted)) return true
  const [a, b] = [plainNumber(typed), plainNumber(accepted)]
  // A number is only a number: 3 + 4 does not fill a blank whose answer is 7.
  if (a || b) return !!a && !!b && fractionsEqual(a, b)
  const key = termKey(typed)
  return key !== null && key === termKey(accepted)
}

export function matchBlank(typed: string, blank: FillBlank): boolean {
  if (!typed.trim()) return false
  if (isChoiceBlank(blank)) return blank.acceptedAnswers.includes(typed)
  return blank.acceptedAnswers.some((accepted) => sameAnswer(typed, accepted))
}

/** Right or wrong, blank by blank. */
export const checkBlanks = (blanks: readonly FillBlank[], values: readonly string[]): boolean[] =>
  blanks.map((blank, i) => matchBlank(values[i] ?? '', blank))
