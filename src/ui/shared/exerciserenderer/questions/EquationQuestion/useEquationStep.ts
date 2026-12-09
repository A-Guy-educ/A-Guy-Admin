import { useState } from 'react'
import type { IndependenceLevel, StepOutcome } from '@/infra/math/equation/equation_independence'
import { isHelpful } from '@/infra/math/equation/equation_solver'
import { applyMove } from '@/infra/math/equation/equation_split'
import {
  checkTypedSides,
  hintFor,
  isOperationProblem,
  parseOperation,
} from '@/infra/math/equation/equation_typed'
import type { Equation, EquationOperation, Letter } from '@/infra/math/equation/equation_types'
import type { FeedbackTone } from '../shared/StepFeedback'
import type { LineDraft } from './TypedLineRow'
import { HINT_KEYS, OPERATION_PROBLEM_KEYS, isSplit, typedWrongKey } from './equationLabels'

/** The step being worked on: a picked move awaiting its line, what is typed, and how it went. */
export interface StepDraft extends LineDraft {
  picked: EquationOperation | null
  attempts: number
  hinted: boolean
}

const EMPTY_DRAFT: StepDraft = {
  picked: null,
  attempts: 0,
  hinted: false,
  left: '',
  right: '',
  move: '',
}

/** A note under the notebook, by i18n key. */
export interface StepNote {
  tone: FeedbackTone
  key: string
}

interface EquationStepOptions {
  /** The equation being solved (its one unknown unmarked); none once it is solved. */
  active: Equation | undefined
  level: IndependenceLevel
  /** The unknown's letter, y in the second part of a system. */
  letter?: Letter
  /** Keep the move, with how the step went for the independence level. */
  onCommit: (operation: EquationOperation, outcome: StepOutcome) => void
  onNote: (note: StepNote | null) => void
}

/**
 * One step of a one-unknown equation at any independence level: picking a
 * move (applied at once at level 1 and for splits), writing the next line and
 * checking it by value, and the hint. Shared by the equation block and the
 * one-unknown parts of a system.
 */
export function useEquationStep({
  active,
  level,
  letter = 'x',
  onCommit,
  onNote,
}: EquationStepOptions) {
  const [draft, setDraft] = useState<StepDraft>(EMPTY_DRAFT)

  const commit = (operation: EquationOperation) => {
    const outcome = {
      helpful: !!active && isHelpful(active, operation),
      hinted: draft.hinted,
      attempts: draft.attempts,
    }
    setDraft(EMPTY_DRAFT)
    onCommit(operation, outcome)
  }

  const fail = (key: string) => {
    setDraft((d) => ({ ...d, attempts: d.attempts + 1 }))
    onNote({ tone: 'bad', key })
  }

  const pick = (operation: EquationOperation) => {
    if (!active || !applyMove(active, operation)) return fail('equationMoveNoFit')
    if (level === 1 || isSplit(operation)) return commit(operation)
    setDraft((d) => ({ ...d, picked: operation, move: '' }))
    onNote(null)
  }

  const checkLine = () => {
    if (!active) return
    const operation = draft.picked ?? parseOperation(draft.move, letter)
    if (isOperationProblem(operation)) return fail(OPERATION_PROBLEM_KEYS[operation])
    const next = applyMove(active, operation)
    if (!next) return fail('equationMoveNoFit')
    if (next.length > 1) return commit(operation)
    const typed = level === 2 ? { right: draft.right } : { left: draft.left, right: draft.right }
    const { wrong, unreadable } = checkTypedSides(typed, next[0], letter)
    if (unreadable) return fail('equationTypedUnreadable')
    if (wrong.length) return fail(typedWrongKey(wrong))
    commit(operation)
  }

  const showHint = () => {
    if (!active) return
    setDraft((d) => ({ ...d, hinted: true }))
    const kind = hintFor(active)
    const writingLine = draft.picked || draft.move.trim()
    if (writingLine || !kind) {
      onNote({ tone: 'hint', key: level === 2 ? 'equationHintOneSide' : 'equationHintBothSides' })
    } else onNote({ tone: 'hint', key: HINT_KEYS[kind] })
  }

  const writing = !!active && (level === 4 || (level > 1 && !!draft.picked))
  const expected = writing && active && draft.picked ? applyMove(active, draft.picked) : null

  return {
    draft,
    updateDraft: (change: Partial<StepDraft>) => setDraft((d) => ({ ...d, ...change })),
    pick,
    checkLine,
    showHint,
    restart: () => setDraft(EMPTY_DRAFT),
    writing,
    expected,
  }
}
