/**
 * Pick the option buttons for the current line: at least one correct next
 * line and at least one typical mistake, the rest drawn from both, shuffled.
 */
import { frac, isInteger, isZero } from '@/infra/math/equation/equation_fraction'
import { seededRandom, shuffle } from '@/infra/math/equation/equation_options'
import { num, type Expr } from '@/infra/math/equation/equation_types'
import { lineLatex } from './algebra_print'
import { ALGEBRA_RULES, algebraKey, correctMoves } from './algebra_solver'
import type { AlgebraMistake, AlgebraTechnique, MistakeReason, MoveLabel } from './algebra_types'
import { equivalent } from './algebra_value'

export const ALGEBRA_OPTION_COUNT = 3

export type AlgebraOption = {
  key: string
  result: Expr
  /** What the button shows: the next line, or the operation to do (order of operations). */
  display: string
} & ({ correct: true; label: MoveLabel } | { correct: false; reason: MistakeReason })

/** The first whole number nudged away from zero, as a generic arithmetic slip. */
function bumpNumber(e: Expr): Expr | null {
  const firstIn = (items: Expr[]): Expr[] | null => {
    for (let i = 0; i < items.length; i++) {
      const bumped = bumpNumber(items[i])
      if (bumped) return items.map((item, k) => (k === i ? bumped : item))
    }
    return null
  }
  switch (e.type) {
    case 'num':
      return isInteger(e.value) && !isZero(e.value)
        ? num(frac(e.value.n + Math.sign(e.value.n)))
        : null
    case 'var':
      return null
    case 'neg': {
      const arg = bumpNumber(e.arg)
      return arg && { ...e, arg }
    }
    case 'sqrt': {
      const arg = bumpNumber(e.arg)
      return arg && { ...e, arg }
    }
    case 'power': {
      const base = bumpNumber(e.base)
      return base && { ...e, base }
    }
    case 'sum': {
      const terms = firstIn(e.terms)
      return terms && { ...e, terms }
    }
    case 'product': {
      const factors = firstIn(e.factors)
      return factors && { ...e, factors }
    }
    case 'quotient': {
      const top = bumpNumber(e.num)
      if (top) return { ...e, num: top }
      const bottom = bumpNumber(e.den)
      return bottom && { ...e, den: bottom }
    }
  }
}

export function generateAlgebraOptions(
  e: Expr,
  technique: AlgebraTechnique,
  seed: string,
  count = ALGEBRA_OPTION_COUNT,
): AlgebraOption[] {
  const random = seededRandom(seed)
  const face = (m: { result: Expr; display?: string }) =>
    m.display ?? lineLatex(m.result, technique)
  const correct: AlgebraOption[] = correctMoves(e, technique).map((m) => ({
    key: m.key,
    result: m.result,
    display: face(m),
    correct: true,
    label: m.label,
  }))
  if (!correct.length) return []

  const taken = new Set([algebraKey(e), ...correct.map((o) => o.key)])
  // An arithmetic slip fills in when a line has few typical mistakes. Order of
  // operations shows operations, not lines, so it gets misread signs instead.
  const slip = technique === 'order' ? null : bumpNumber(correct[0].result)
  const candidates: AlgebraMistake[] = [
    ...shuffle(ALGEBRA_RULES[technique].mistakes(e), random),
    ...(slip ? [{ result: slip, reason: 'arithmetic' as const }] : []),
  ]
  const wrong = candidates.reduce<AlgebraOption[]>((acc, m) => {
    const key = algebraKey(m.result)
    if (taken.has(key) || acc.some((o) => o.key === key) || equivalent(m.result, e)) return acc
    return [...acc, { key, result: m.result, display: face(m), correct: false, reason: m.reason }]
  }, [])

  const [main, ...otherCorrect] = correct
  const [firstWrong, ...otherWrong] = wrong
  const extra = shuffle([...otherCorrect, ...otherWrong], random)
  const picked = [main, firstWrong, ...extra].filter(Boolean).slice(0, count)
  return shuffle(picked, random)
}
