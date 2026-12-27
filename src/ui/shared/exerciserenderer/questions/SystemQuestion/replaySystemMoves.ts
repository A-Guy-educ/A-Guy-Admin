import { isHelpful } from '@/infra/math/equation/equation_solver'
import { replaySystem } from '@/infra/math/system/system_moves'
import { activeEquation } from '@/infra/math/system/system_solver'
import type { SystemMove, SystemState } from '@/infra/math/system/system_types'

export interface PlayedSystemMove {
  move: SystemMove
  before: SystemState
  after: SystemState
  /** A move of the one-unknown equation that did not help; moves of the pair are only kept when correct. */
  helpful: boolean
}

/** Replay saved moves; stops at one that no longer applies. */
export function replaySystemMoves(
  start: SystemState,
  moves: readonly SystemMove[],
): PlayedSystemMove[] {
  const states = replaySystem(start, moves)
  return states.map((after, index) => {
    const before = index ? states[index - 1] : start
    const move = moves[index]
    const equation = move.kind === 'step' ? activeEquation(before) : null
    return {
      move,
      before,
      after,
      helpful: move.kind !== 'step' || (!!equation && isHelpful(equation, move.op)),
    }
  })
}
