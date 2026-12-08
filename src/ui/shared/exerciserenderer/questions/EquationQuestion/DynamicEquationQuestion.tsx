'use client'

import React, { useMemo, useState } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import {
  INDEPENDENCE_LEVELS,
  type IndependenceLevel,
} from '@/infra/math/equation/equation_independence'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import { generateOptions } from '@/infra/math/equation/equation_options'
import {
  activeIndex,
  getUnhelpfulReason,
  stateSolutions,
} from '@/infra/math/equation/equation_solver'
import { dynamicEquationOf } from '@/infra/math/equation/equation_source'
import type { EquationOperation } from '@/infra/math/equation/equation_types'
import type { QuestionEquationBlock, UserAnswer } from '../../types'
import { IndependenceBar } from '../shared/IndependenceBar'
import { StepFeedback } from '../shared/StepFeedback'
import { useIndependence } from '../shared/useIndependence'
import { EquationOptionButtons } from './EquationOptionButtons'
import { EquationPlayedStep } from './EquationPlayedStep'
import { EquationSolvedPanel } from './EquationSolvedPanel'
import { EquationTypingControls } from './EquationTypingControls'
import { NotebookRule, StateRow } from './NotebookRow'
import { TypedLineRow } from './TypedLineRow'
import { LEVEL_KEYS, NOTE_KEYS } from './equationLabels'
import { replayMoves } from './replayMoves'
import { useEquationStep, type StepNote } from './useEquationStep'

interface DynamicEquationQuestionProps {
  question: QuestionEquationBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  t: (key: string) => string
  prompt: React.ReactNode
  /** The student's saved independence level, when the host keeps one. */
  level?: IndependenceLevel
  onLevelChange?: (level: IndependenceLevel) => void
}

export const EQUATION_LEVELS = INDEPENDENCE_LEVELS.map((level) => ({
  level,
  key: LEVEL_KEYS[level],
}))

export const STEP_BUTTON =
  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-body-sm text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent hover:border-border/20 transition-all duration-normal'

/**
 * Dynamic mode: options are generated after every move, always mixing helpful
 * and unhelpful ones. At higher independence levels the student also writes
 * the next line (2: its right side, 3: both sides, 4: the move as well, with
 * no options); a typed side passes when it has the right value. Clean steps
 * move the student up a level, a run of hints or mistakes moves them down.
 */
export function DynamicEquationQuestion(props: DynamicEquationQuestionProps) {
  const { question, answer, onChange, t, prompt } = props
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState<StepNote | null>(null)
  const independence = useIndependence({
    startLevel: question.startLevel,
    auto: question.autoLevel ?? true,
    top: 4,
    level: props.level,
    onLevelChange: props.onLevelChange,
  })
  const level = independence.progress.level
  const start = useMemo(() => dynamicEquationOf(question), [question])
  const operations = useMemo(
    () => (answer.type === 'equation' ? (answer.operations ?? []) : []),
    [answer],
  )
  const played = useMemo(() => (start ? replayMoves(start, operations) : []), [start, operations])
  const current = useMemo(() => played.at(-1)?.after ?? (start ? [start] : []), [played, start])
  const solutions = current.length ? stateSolutions(current) : null
  const active = current[activeIndex(current)]
  const optionCount = question.optionCount ?? 3
  const options = useMemo(
    () =>
      active && level < 4
        ? generateOptions(active, `${question.id}:${attempt}:${played.length}`, optionCount)
        : [],
    [active, level, question.id, attempt, played.length, optionCount],
  )

  const save = (next: EquationOperation[]) =>
    onChange({ type: 'equation', completedSteps: next.length, operations: next })

  const step = useEquationStep({
    active,
    level,
    onCommit: (operation, outcome) => {
      const change = independence.record(outcome)
      if (change === 'up') setMessage({ tone: 'good', key: 'equationLevelUp' })
      else if (change === 'down') setMessage({ tone: 'hint', key: 'equationLevelDown' })
      else setMessage(null)
      save([...played.map((p) => p.operation), operation])
    },
    onNote: setMessage,
  })

  if (!start) return <div className="flex flex-col gap-content-gap">{prompt}</div>

  const restartStep = () => {
    step.restart()
    setMessage(null)
  }
  const undo = () => {
    restartStep()
    save(played.slice(0, -1).map((p) => p.operation))
  }
  const reset = () => {
    restartStep()
    setAttempt((n) => n + 1)
    save([])
  }
  const selectLevel = (next: IndependenceLevel) => {
    independence.setLevel(next)
    restartStep()
  }

  const last = played.at(-1)
  const note: StepNote | null =
    message ??
    (last && !last.helpful && !solutions
      ? { tone: 'hint', key: NOTE_KEYS[getUnhelpfulReason(last.before, last.operation)] }
      : null)
  const writing = !solutions && step.writing

  return (
    <div className="flex flex-col gap-content-gap">
      {prompt}
      <IndependenceBar
        progress={independence.progress}
        levels={EQUATION_LEVELS}
        onSelect={selectLevel}
        t={t}
      />

      <div
        aria-live="polite"
        className="rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
      >
        <StateRow state={[start]} t={t} />
        {played.map((p, index) => (
          <EquationPlayedStep key={index} {...p} t={t} />
        ))}
        {writing && (
          <>
            <NotebookRule />
            <TypedLineRow
              level={level as 2 | 3 | 4}
              draft={step.draft}
              onDraft={step.updateDraft}
              givenLeft={
                step.expected?.length === 1 ? equationLatex(step.expected[0]).left : undefined
              }
              operation={step.draft.picked}
              onSubmit={step.checkLine}
              t={t}
            />
          </>
        )}
      </div>

      {note && <StepFeedback tone={note.tone} text={t(note.key)} />}

      {solutions ? (
        <EquationSolvedPanel start={start} solutions={solutions} t={t} />
      ) : writing ? (
        <EquationTypingControls
          level={level}
          picked={step.draft.picked}
          onCheck={step.checkLine}
          onChangeMove={restartStep}
          onPick={step.pick}
          onHint={step.showHint}
          t={t}
        />
      ) : (
        <EquationOptionButtons
          options={options}
          onChoose={step.pick}
          onHint={step.showHint}
          t={t}
        />
      )}

      {played.length > 0 && (
        <div className="flex gap-1">
          <button type="button" onClick={undo} className={STEP_BUTTON}>
            <Undo2 className="w-3.5 h-3.5" />
            {t('equationUndo')}
          </button>
          <button type="button" onClick={reset} className={STEP_BUTTON}>
            <RotateCcw className="w-3.5 h-3.5" />
            {t('equationReset')}
          </button>
        </div>
      )}
    </div>
  )
}
