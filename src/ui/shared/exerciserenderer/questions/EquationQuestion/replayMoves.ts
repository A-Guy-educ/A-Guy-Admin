import { activeIndex, applyToState, isHelpful } from '@/infra/math/equation/equation_solver'
import type {
  Equation,
  EquationOperation,
  EquationState,
} from '@/infra/math/equation/equation_types'

export interface PlayedStep {
  operation: EquationOperation
  /** The alternative the move acted on. */
  before: Equation
  after: EquationState
  helpful: boolean
}

/** Replay saved moves on the alternative being solved; stops at one that no longer applies. */
export function replayMoves(
  start: Equation,
  operations: readonly EquationOperation[],
): PlayedStep[] {
  const played: PlayedStep[] = []
  for (const operation of operations) {
    const state = played.at(-1)?.after ?? [start]
    const before = state[activeIndex(state)]
    const after = before && applyToState(state, operation)
    if (!after) break
    played.push({ operation, before, after, helpful: isHelpful(before, operation) })
  }
  return played
}
