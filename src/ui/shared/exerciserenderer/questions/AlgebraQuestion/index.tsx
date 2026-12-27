'use client'

import React, { useMemo, useState } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import { algebraExpressionOf } from '@/infra/math/algebra/algebra_analysis'
import { generateAlgebraOptions, type AlgebraOption } from '@/infra/math/algebra/algebra_options'
import { lineLatex } from '@/infra/math/algebra/algebra_print'
import {
  correctMoves,
  isAlgebraDone,
  replayAlgebra,
  type KeyedMove,
} from '@/infra/math/algebra/algebra_solver'
import { algebraHint, fillsHole, lineStart, typedMove } from '@/infra/math/algebra/algebra_typed'
import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import type { QuestionAlgebraBlock, RichTextBlock, UserAnswer } from '../../types'
import { RichTextRenderer } from '../../blocks/RichTextRenderer'
import { readAlgebraSteps } from '../../utils/answerChecking'
import { IndependenceBar } from '../shared/IndependenceBar'
import { StepFeedback, type FeedbackTone } from '../shared/StepFeedback'
import { useIndependence } from '../shared/useIndependence'
import { AlgebraLine } from './AlgebraLine'
import { AlgebraOptionList } from './AlgebraOptionList'
import { AlgebraSolvedPanel } from './AlgebraSolvedPanel'
import { AlgebraTypingPanel } from './AlgebraTypingPanel'
import { ALGEBRA_LEVELS, NOTE_KEYS, ORDER_HINT_KEYS, moveCaption, promptKey } from './algebraLabels'

interface AlgebraQuestionProps {
  question: QuestionAlgebraBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  t: (key: string) => string
  /** The student's saved independence level, when the host keeps one. */
  independenceLevel?: IndependenceLevel
  onIndependenceLevelChange?: (level: IndependenceLevel) => void
}

/** The step being worked on: what is typed, wrong picks, and how it went. */
interface StepDraft {
  typed: string
  rejected: string[]
  attempts: number
  hinted: boolean
}

const EMPTY_DRAFT: StepDraft = { typed: '', rejected: [], attempts: 0, hinted: false }

/** A note under the notebook, as markdown (hints may carry math). */
interface Message {
  tone: FeedbackTone
  text: string
}

const BUTTON =
  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-body-sm text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent hover:border-border/20 transition-all duration-normal'

/**
 * Rewrite an expression line by line: open brackets, take out a common
 * factor, reduce a fraction, or compute in the order of operations. At level 1
 * the student picks the next step among correct ones and typical mistakes
 * (each mistake gets a note); at 2 they fill the blank in the next line; at 3
 * they write the whole line. Clean steps move them up, struggling ones down.
 */
export function AlgebraQuestion(props: AlgebraQuestionProps) {
  const { question, answer, onChange, t } = props
  const { technique, prompt } = question
  const [attempt, setAttempt] = useState(0)
  const [draft, setDraft] = useState<StepDraft>(EMPTY_DRAFT)
  const [message, setMessage] = useState<Message | null>(null)
  const independence = useIndependence({
    startLevel: question.startLevel,
    auto: question.autoLevel ?? true,
    top: 3,
    level: props.independenceLevel,
    onLevelChange: props.onIndependenceLevelChange,
  })
  const level = independence.progress.level
  const start = useMemo(() => algebraExpressionOf(question), [question])
  const steps = useMemo(() => readAlgebraSteps(answer), [answer])
  const played = useMemo(
    () => (start ? replayAlgebra(start, technique, steps) : []),
    [start, technique, steps],
  )
  const current = played.at(-1)?.result ?? start
  const done = !!current && isAlgebraDone(current, technique)
  const moves = useMemo(
    () => (current && !done ? correctMoves(current, technique) : []),
    [current, done, technique],
  )
  const optionCount = question.optionCount ?? 3
  const options = useMemo(
    () =>
      current && !done && level === 1
        ? generateAlgebraOptions(
            current,
            technique,
            `${question.id}:${attempt}:${played.length}`,
            optionCount,
          )
        : [],
    [current, done, level, technique, question.id, attempt, played.length, optionCount],
  )

  const promptBlock: RichTextBlock = {
    ...prompt,
    id: `${question.id}-prompt`,
    mediaIds: prompt.mediaIds || [],
  }
  const promptNode = prompt.value.trim() && (
    <div className="text-body-md font-medium text-foreground leading-relaxed">
      <RichTextRenderer block={promptBlock} />
    </div>
  )

  if (!start || !current) return <div className="flex flex-col gap-content-gap">{promptNode}</div>

  const main: KeyedMove | undefined = moves[0]
  const save = (keys: string[]) => onChange({ type: 'algebra', steps: keys })

  const advance = (key: string) => {
    const change = independence.record({
      helpful: true,
      hinted: draft.hinted,
      attempts: draft.attempts,
    })
    setDraft(EMPTY_DRAFT)
    if (change === 'up') setMessage({ tone: 'good', text: t('equationLevelUp') })
    else if (change === 'down') setMessage({ tone: 'hint', text: t('equationLevelDown') })
    else setMessage(null)
    save([...steps.slice(0, played.length), key])
  }

  const miss = (tone: FeedbackTone, text: string, rejectedKey?: string) => {
    setDraft((d) => ({
      ...d,
      attempts: d.attempts + 1,
      rejected: rejectedKey ? [...d.rejected, rejectedKey] : d.rejected,
    }))
    setMessage({ tone, text })
  }

  const choose = (option: AlgebraOption) =>
    option.correct ? advance(option.key) : miss('hint', t(NOTE_KEYS[option.reason]), option.key)

  const check = () => {
    if (!main) return
    if (level === 2) {
      const fits = fillsHole(draft.typed, main, technique)
      if (fits === null) return miss('bad', t('algebraTypedUnreadable'))
      return fits ? advance(main.key) : miss('bad', t('algebraBlankWrong'))
    }
    const found = typedMove(draft.typed, moves, technique)
    if (found === 'unreadable') return miss('bad', t('algebraTypedUnreadable'))
    return found ? advance(found.key) : miss('bad', t('algebraLineWrong'))
  }

  const showHint = () => {
    // At the "write" level the hint starts the line for the student.
    const begun = level === 3 && main && !draft.typed.trim() ? lineStart(main, technique) : ''
    setDraft((d) => ({ ...d, hinted: true, typed: begun || d.typed }))
    if (begun) return setMessage({ tone: 'hint', text: t('algebraHintLineStarted') })
    if (level === 2) return setMessage({ tone: 'hint', text: t('algebraHintComplete') })
    const hint = algebraHint(current, technique, moves)
    if (!hint) return
    const text =
      hint.kind === 'move'
        ? `${t('algebraHintMove')} ${moveCaption(hint.label, t)}`
        : t(ORDER_HINT_KEYS[hint.kind])
    setMessage({ tone: 'hint', text })
  }

  const restartStep = () => {
    setDraft(EMPTY_DRAFT)
    setMessage(null)
  }
  const undo = () => {
    restartStep()
    save(steps.slice(0, Math.max(0, played.length - 1)))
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

  return (
    <div className="flex flex-col gap-content-gap">
      {promptNode}
      <IndependenceBar
        progress={independence.progress}
        levels={ALGEBRA_LEVELS}
        onSelect={selectLevel}
        t={t}
      />

      <div
        aria-live="polite"
        className="rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
      >
        <AlgebraLine latex={lineLatex(start, technique)} />
        {played.map((move, index) => (
          <React.Fragment key={index}>
            <div className="mt-1 text-center text-body-sm font-semibold text-destructive">
              <MathMarkdown content={moveCaption(move.label, t)} />
            </div>
            <AlgebraLine
              latex={lineLatex(move.result, technique)}
              continued
              className={done && index === played.length - 1 ? 'text-success font-semibold' : ''}
            />
          </React.Fragment>
        ))}
        {!done && level === 2 && main?.hole && (
          <AlgebraLine latex={main.hole.latex} continued className="text-muted-foreground" />
        )}
      </div>

      {message && (
        <StepFeedback tone={message.tone}>
          <MathMarkdown content={message.text} />
        </StepFeedback>
      )}

      {done ? (
        <AlgebraSolvedPanel
          start={start}
          result={current}
          withCheck={technique !== 'order'}
          t={t}
        />
      ) : level === 1 ? (
        <AlgebraOptionList
          options={options}
          rejected={draft.rejected}
          compact={technique === 'order'}
          prompt={t(promptKey(level, technique))}
          onChoose={choose}
          onHint={showHint}
          t={t}
        />
      ) : (
        <AlgebraTypingPanel
          level={level === 2 ? 2 : 3}
          value={draft.typed}
          prompt={t(promptKey(level, technique))}
          onValue={(typed) => setDraft((d) => ({ ...d, typed }))}
          onCheck={check}
          onHint={showHint}
          t={t}
        />
      )}

      {played.length > 0 && (
        <div className="flex gap-1">
          <button type="button" onClick={undo} className={BUTTON}>
            <Undo2 className="w-3.5 h-3.5" />
            {t('algebraUndo')}
          </button>
          <button type="button" onClick={reset} className={BUTTON}>
            <RotateCcw className="w-3.5 h-3.5" />
            {t('algebraReset')}
          </button>
        </div>
      )}
    </div>
  )
}
