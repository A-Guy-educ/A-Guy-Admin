'use client'

import React, { useMemo, useState } from 'react'
import { Lightbulb, RotateCcw } from 'lucide-react'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import { generateOptions } from '@/infra/math/equation/equation_options'
import {
  activeIndex,
  applyToState,
  getUnhelpfulReason,
  isHelpful,
  stateSolutions,
} from '@/infra/math/equation/equation_solver'
import { dynamicEquationOf } from '@/infra/math/equation/equation_source'
import type {
  Equation,
  EquationOperation,
  EquationState,
  UnhelpfulReason,
} from '@/infra/math/equation/equation_types'
import type { QuestionEquationBlock, UserAnswer } from '../../types'
import { EquationLine } from './EquationLine'
import { EquationOptionButtons } from './EquationOptionButtons'
import { EquationPlayedStep } from './EquationPlayedStep'
import { EquationSolvedPanel } from './EquationSolvedPanel'

interface DynamicEquationQuestionProps {
  question: QuestionEquationBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  t: (key: string) => string
  prompt: React.ReactNode
}

interface PlayedStep {
  operation: EquationOperation
  /** The alternative the move acted on. */
  before: Equation
  after: EquationState
  helpful: boolean
}

const NOTE_KEYS: Record<UnhelpfulReason, string> = {
  variable: 'equationNoteVariable',
  number: 'equationNoteNumber',
  divide: 'equationNoteDivide',
  clear: 'equationNoteClear',
  brackets: 'equationNoteBrackets',
  fraction: 'equationNoteFraction',
}

/** Replay saved moves on the alternative being solved; stops at one that no longer applies. */
function replay(start: Equation, operations: readonly EquationOperation[]): PlayedStep[] {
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

/**
 * Dynamic mode: options are generated from the current line after every
 * choice, always mixing helpful and unhelpful moves. Every choice is applied
 * (the equation stays balanced); unhelpful ones get a note. A line can split
 * into alternatives (x − 2 = 0 or x + 2 = 0), solved one at a time. Ends with
 * a substitution check for every x.
 */
export function DynamicEquationQuestion(props: DynamicEquationQuestionProps) {
  const { question, answer, onChange, t, prompt } = props
  const [attempt, setAttempt] = useState(0)
  const start = useMemo(() => dynamicEquationOf(question), [question])
  const operations = useMemo(
    () => (answer.type === 'equation' ? (answer.operations ?? []) : []),
    [answer],
  )
  const played = useMemo(() => (start ? replay(start, operations) : []), [start, operations])
  const current = useMemo(() => played.at(-1)?.after ?? (start ? [start] : []), [played, start])
  const solutions = current.length ? stateSolutions(current) : null
  const active = current[activeIndex(current)]
  const options = useMemo(
    () => (active ? generateOptions(active, `${question.id}:${attempt}:${played.length}`) : []),
    [active, question.id, attempt, played.length],
  )

  if (!start) return <div className="flex flex-col gap-content-gap">{prompt}</div>

  const last = played.at(-1)
  const noteKey =
    last && !last.helpful && NOTE_KEYS[getUnhelpfulReason(last.before, last.operation)]
  const startLine = equationLatex(start)

  const choose = (operation: EquationOperation) => {
    const next = [...played.map((p) => p.operation), operation]
    onChange({ type: 'equation', completedSteps: next.length, operations: next })
  }

  const reset = () => {
    setAttempt((n) => n + 1)
    onChange({ type: 'equation', completedSteps: 0, operations: [] })
  }

  return (
    <div className="flex flex-col gap-content-gap">
      {prompt}

      <div
        aria-live="polite"
        className="rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
      >
        <EquationLine left={startLine.left} right={startLine.right} />
        {played.map((step, index) => (
          <EquationPlayedStep key={index} {...step} t={t} />
        ))}
      </div>

      {noteKey && !solutions && (
        <div
          role="status"
          className="flex items-start gap-content-gap-xs rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-body-sm text-foreground"
        >
          <Lightbulb className="w-4 h-4 mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{t(noteKey)}</span>
        </div>
      )}

      {solutions ? (
        <EquationSolvedPanel start={start} solutions={solutions} t={t} />
      ) : (
        <EquationOptionButtons options={options} onChoose={choose} t={t} />
      )}

      {played.length > 0 && (
        <button
          type="button"
          onClick={reset}
          className="self-start inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-body-sm text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent hover:border-border/20 transition-all duration-normal"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {t('equationReset')}
        </button>
      )}
    </div>
  )
}
