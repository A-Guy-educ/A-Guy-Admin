'use client'

import React, { useMemo, useState } from 'react'
import { Lightbulb, RotateCcw } from 'lucide-react'
import { algebraExpressionOf } from '@/infra/math/algebra/algebra_analysis'
import { generateAlgebraOptions, type AlgebraOption } from '@/infra/math/algebra/algebra_options'
import { isAlgebraDone, replayAlgebra } from '@/infra/math/algebra/algebra_solver'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import type { QuestionAlgebraBlock, RichTextBlock, UserAnswer } from '../../types'
import { RichTextRenderer } from '../../blocks/RichTextRenderer'
import { readAlgebraSteps } from '../../utils/answerChecking'
import { AlgebraLine } from './AlgebraLine'
import { AlgebraOptionList } from './AlgebraOptionList'
import { AlgebraSolvedPanel } from './AlgebraSolvedPanel'
import { NOTE_KEYS, moveCaption } from './algebraLabels'

interface AlgebraQuestionProps {
  question: QuestionAlgebraBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  t: (key: string) => string
}

/**
 * Rewrite an expression line by line (open brackets, take out a common
 * factor, reduce a fraction). Options are generated after every line: correct
 * next lines and typical mistakes. A mistake is crossed out with a note on
 * what went wrong; a correct pick adds the line under its caption.
 */
export function AlgebraQuestion({ question, answer, onChange, t }: AlgebraQuestionProps) {
  const [attempt, setAttempt] = useState(0)
  const [rejected, setRejected] = useState<AlgebraOption[]>([])
  const { technique, prompt } = question
  const start = useMemo(() => algebraExpressionOf(question), [question])
  const steps = useMemo(() => readAlgebraSteps(answer), [answer])
  const played = useMemo(
    () => (start ? replayAlgebra(start, technique, steps) : []),
    [start, technique, steps],
  )
  const current = played.at(-1)?.result ?? start
  const done = !!current && isAlgebraDone(current, technique)
  const options = useMemo(
    () =>
      !current || done
        ? []
        : generateAlgebraOptions(current, technique, `${question.id}:${attempt}:${played.length}`),
    [current, done, technique, question.id, attempt, played.length],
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

  const choose = (option: AlgebraOption) => {
    if (!option.correct) {
      setRejected((prev) => [...prev, option])
      return
    }
    setRejected([])
    onChange({ type: 'algebra', steps: [...steps.slice(0, played.length), option.key] })
  }

  const reset = () => {
    setRejected([])
    setAttempt((n) => n + 1)
    onChange({ type: 'algebra', steps: [] })
  }

  const lastRejected = rejected.at(-1)

  return (
    <div className="flex flex-col gap-content-gap">
      {promptNode}

      <div
        aria-live="polite"
        className="rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
      >
        <AlgebraLine latex={exprLatex(start)} />
        {played.map((move, index) => (
          <React.Fragment key={index}>
            <div className="mt-1 text-center text-body-sm font-semibold text-destructive">
              <MathMarkdown content={moveCaption(move.label, t)} />
            </div>
            <AlgebraLine
              latex={exprLatex(move.result)}
              continued
              className={done && index === played.length - 1 ? 'text-success font-semibold' : ''}
            />
          </React.Fragment>
        ))}
      </div>

      {lastRejected && !lastRejected.correct && !done && (
        <div
          role="status"
          className="flex items-start gap-content-gap-xs rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-body-sm text-foreground"
        >
          <Lightbulb className="w-4 h-4 mt-0.5 shrink-0 text-warning" aria-hidden="true" />
          <span>{t(NOTE_KEYS[lastRejected.reason])}</span>
        </div>
      )}

      {done ? (
        <AlgebraSolvedPanel start={start} result={current} t={t} />
      ) : (
        <AlgebraOptionList
          options={options}
          rejected={rejected.map((o) => o.key)}
          onChoose={choose}
          t={t}
        />
      )}

      {played.length > 0 && (
        <button
          type="button"
          onClick={reset}
          className="self-start inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-body-sm text-muted-foreground hover:bg-muted hover:text-foreground border border-transparent hover:border-border/20 transition-all duration-normal"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {t('algebraReset')}
        </button>
      )}
    </div>
  )
}
