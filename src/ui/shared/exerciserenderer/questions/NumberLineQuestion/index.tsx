/**
 * A number line question: the student types the missing numbers into the
 * boxes under the ticks and places numbers on the line. After Check each box
 * and each placed number shows whether it is right.
 */

'use client'

import React, { useMemo, useState } from 'react'
import { Check, X } from 'lucide-react'
import { blankTicks, numberLatex, readNumber, valueKey } from '@/infra/math/numberline/numberline'
import { cn } from '@/infra/utils/ui'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { GraphWithPrompt } from '../../blocks/GraphWithPrompt'
import { NumberLineView, type LinePoint } from '../../blocks/NumberLineRenderer'
import type { CheckResult, NumberLineBlock, UserAnswer } from '../../types'
import { numberLineResults, readNumberLineAnswer } from '../../utils/answerChecking'

interface NumberLineQuestionProps {
  question: NumberLineBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  disabled: boolean
  checkResult: CheckResult | null
  t: (key: string) => string
}

const boxTone = (result: boolean | undefined) =>
  cn(
    result === true && 'border-success bg-success/10',
    result === false && 'border-destructive bg-destructive/10',
    result === undefined &&
      'border-[hsl(var(--tab-ask)/0.4)] bg-[hsl(var(--tab-ask)/0.04)] focus:border-[hsl(var(--tab-ask))] focus:outline-none',
  )

const chipTone = (result: boolean | null | undefined, next: boolean) =>
  cn(
    result === true && 'border-success bg-success/10 text-success',
    result === false && 'border-destructive bg-destructive/10 text-destructive',
    result == null && next && 'border-primary bg-primary/10 text-foreground',
    result == null && !next && 'border-border/60 bg-background text-foreground',
  )

export function NumberLineQuestion({
  question,
  answer,
  onChange,
  disabled,
  checkResult,
  t,
}: NumberLineQuestionProps) {
  const spec = question.axis
  const { marks } = question.answer
  const boxKeys = useMemo(() => blankTicks(question.answer).map(valueKey), [question.answer])
  const saved = readNumberLineAnswer(answer, boxKeys.length, marks.length)
  const answered =
    saved.values.some((value) => value.trim()) || saved.marks.some((mark) => mark !== null)
  const results = checkResult && answered ? numberLineResults(question, answer) : null
  // The number the next press places: the one the student picked, else the first not placed.
  const [picked, setPicked] = useState<number | null>(null)
  const next = disabled ? -1 : (picked ?? saved.marks.findIndex((mark) => mark === null))

  const save = (change: Partial<typeof saved>) =>
    onChange({ type: 'numberLine', ...saved, ...change })
  const setMark = (slot: number, value: number | null) =>
    save({ marks: saved.marks.map((mark, i) => (i === slot ? value : mark)) })

  const markLatex = (i: number) => {
    const value = readNumber(marks[i])
    return value ? numberLatex(value, spec.format) : marks[i]
  }
  // Points on the line are the placed marks; `slots` maps each back to its mark.
  const slots = saved.marks.flatMap((mark, i) => (mark === null ? [] : [i]))
  const points: LinePoint[] = slots.map((i) => ({
    value: saved.marks[i]!,
    label: markLatex(i),
    result: results?.marks[i] ?? null,
  }))

  const renderBox = (i: number) => {
    const value = saved.values[i]
    const result = results?.boxes[i]
    return (
      <span className="inline-flex items-center gap-0.5">
        <input
          type="text"
          dir="ltr"
          inputMode="text"
          value={value}
          readOnly={disabled}
          aria-label={t('blankLabel').replace('{n}', String(i + 1))}
          onChange={(e) =>
            save({ values: saved.values.map((v, k) => (k === i ? e.target.value : v)) })
          }
          // Fixed width (inline too) so a box never spills onto the next tick.
          style={{ width: '3.5rem' }}
          className={cn(
            'w-14 rounded-md border-2 px-1 py-0.5 text-center text-body-sm transition-colors duration-normal',
            boxTone(result),
          )}
        />
        {result === true && <Check className="h-3.5 w-3.5 text-success" aria-hidden />}
        {result === false && <X className="h-3.5 w-3.5 text-destructive" aria-hidden />}
      </span>
    )
  }

  const instruction =
    disabled || !marks.length
      ? null
      : next >= 0
        ? t('numberLinePlace').replace('{number}', marks[next])
        : t('numberLineAdjust')

  return (
    <div className="flex flex-col gap-content-gap">
      <GraphWithPrompt
        blockId={question.id}
        layout={question.layout === 'textBelow' ? 'textBelow' : 'textAbove'}
        prompt={question.prompt}
      >
        <NumberLineView
          spec={spec}
          boxes={boxKeys}
          renderBox={renderBox}
          points={points}
          interaction={
            marks.length
              ? {
                  disabled,
                  onPlace: (value) => {
                    if (next < 0) return
                    setMark(next, value)
                    setPicked(null)
                  },
                  onMove: (point, value) => setMark(slots[point], value),
                  onRemove: (point) => {
                    setMark(slots[point], null)
                    setPicked(slots[point])
                  },
                }
              : undefined
          }
        />
      </GraphWithPrompt>

      {marks.length > 0 && (
        <div className="flex flex-wrap items-center gap-content-gap-xs" dir="ltr">
          {marks.map((mark, i) => (
            <span
              key={i}
              className={cn(
                'inline-flex items-center rounded-full border-2 text-body-sm font-semibold transition-colors duration-normal',
                chipTone(results?.marks[i], i === next),
              )}
            >
              <button
                type="button"
                disabled={disabled}
                aria-pressed={i === next}
                aria-label={t('numberLinePick').replace('{number}', mark)}
                onClick={() => setPicked(i)}
                className="inline-flex items-center gap-1.5 px-3 py-1"
              >
                <span
                  aria-hidden
                  className={cn(
                    'h-2.5 w-2.5 rounded-full border-2 border-current',
                    saved.marks[i] !== null && 'bg-current',
                  )}
                />
                <MathMarkdown content={`$${markLatex(i)}$`} />
              </button>
              {saved.marks[i] !== null && !disabled && (
                <button
                  type="button"
                  aria-label={t('numberLineRemove').replace('{number}', mark)}
                  onClick={() => {
                    setMark(i, null)
                    setPicked(i)
                  }}
                  className="pe-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {instruction && <p className="text-body-sm text-muted-foreground">{instruction}</p>}
    </div>
  )
}
