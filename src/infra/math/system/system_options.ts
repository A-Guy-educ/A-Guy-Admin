/**
 * Pick the option buttons while the pair is reduced or a value goes back: at
 * least one correct next line and at least one typical mistake, the rest drawn
 * from both, shuffled. The one-unknown part uses the equation engine's options.
 */
import { equationLatex } from '@/infra/math/equation/equation_latex'
import { seededRandom, shuffle } from '@/infra/math/equation/equation_options'
import type { Equation } from '@/infra/math/equation/equation_types'
import { sameEquation } from './system_linear'
import { systemMistakes } from './system_mistakes'
import { moveLine, type PairMove } from './system_moves'
import { correctSystemMoves, isPairMove } from './system_solver'
import type { SystemMethod, SystemMistakeReason, SystemState } from './system_types'

export const SYSTEM_OPTION_COUNT = 3

/** A line of the pair as LaTeX, letters as marked. */
export function systemLineLatex(eq: Equation): string {
  const { left, right } = equationLatex(eq)
  return `${left} = ${right}`
}

export type SystemOption = {
  key: string
  /** The next line the button shows. */
  display: string
  line: Equation
} & ({ correct: true; move: PairMove } | { correct: false; reason: SystemMistakeReason })

export function generateSystemOptions(
  state: SystemState,
  method: SystemMethod,
  seed: string,
  count = SYSTEM_OPTION_COUNT,
): SystemOption[] {
  const random = seededRandom(seed)
  const correct = correctSystemMoves(state, method)
    .filter(isPairMove)
    .reduce<SystemOption[]>((acc, move) => {
      const line = moveLine(state, move)
      // (1) + (2) and (2) + (1) write the same line.
      if (!line || acc.some((o) => sameEquation(o.line, line))) return acc
      const key = systemLineLatex(line)
      return [...acc, { key, display: key, line, correct: true, move }]
    }, [])
  if (!correct.length) return []

  const wrong = shuffle(systemMistakes(state, method), random).reduce<SystemOption[]>(
    (acc, { line, reason }) => {
      if ([...correct, ...acc].some((o) => sameEquation(o.line, line))) return acc
      const key = systemLineLatex(line)
      return [...acc, { key, display: key, line, correct: false, reason }]
    },
    [],
  )

  const [main, ...otherCorrect] = shuffle(correct, random)
  const [firstWrong, ...otherWrong] = wrong
  const extra = shuffle([...otherCorrect, ...otherWrong], random)
  const picked = [main, firstWrong, ...extra].filter(Boolean).slice(0, count)
  return shuffle(picked, random)
}
