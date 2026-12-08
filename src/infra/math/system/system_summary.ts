/**
 * A student's work on a system as short text for the AI tutor: the method,
 * each line written, and whether it is solved.
 */
import { equationLatexWith } from '@/infra/math/equation/equation_latex'
import { moveLine, replaySystem, systemStage } from './system_moves'
import { systemLineLatex } from './system_options'
import type { SystemMethod, SystemMove, SystemState } from './system_types'

export function systemAnswerSummary(
  start: SystemState,
  method: SystemMethod | null,
  moves: readonly SystemMove[],
): string {
  const states = replaySystem(start, moves)
  const lines = states.map((after, index) => {
    const move = moves[index]
    if (move.kind !== 'step') {
      const line = moveLine(index ? states[index - 1] : start, move)
      return line ? systemLineLatex(line) : move.kind
    }
    const single = after.single
    const { left, right } = single
      ? equationLatexWith(single.state[0], { letter: single.letter })
      : { left: '?', right: '?' }
    return `${left} = ${right}`
  })
  const last = states.at(-1)
  const solved = states.length === moves.length && !!last && systemStage(last) === 'done'
  const count = `${moves.length} ${moves.length === 1 ? 'move' : 'moves'}`
  return `${method ?? 'no method yet'}, ${count}${lines.length ? `: ${lines.join('; ')}` : ''}${solved ? ', solved' : ''}`
}
