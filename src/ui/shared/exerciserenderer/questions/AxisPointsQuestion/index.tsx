/**
 * Marking points on an axis board: the student taps the grid to place each
 * point the question asks for, drags to adjust, and checks. After Check each
 * point turns green or red; swapped coordinates get their own note.
 */

'use client'

import React, { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { checkMarks, markLabel, snapOf, type PlanePoint } from '@/infra/math/points/points_marking'
import { resolveViewport } from '@/infra/utils/graphics/viewport-utils'
import { cn } from '@/infra/utils/ui'
import { GraphWithPrompt } from '../../blocks/GraphWithPrompt'
import type { CheckResult, MarkPointsBlock, UserAnswer } from '../../types'
import { readMarkedPoints } from '../../utils/answerChecking'
import { StepFeedback } from '../shared/StepFeedback'
import { MarkingBoard } from './MarkingBoard'
import type { MarkSlot } from './useMarkingLayer'

interface AxisPointsQuestionProps {
  question: MarkPointsBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  disabled: boolean
  checkResult: CheckResult | null
  t: (key: string) => string
}

const chipTone = (result: boolean | null | undefined, next: boolean) =>
  cn(
    result === true && 'border-success bg-success/10 text-success',
    result === false && 'border-destructive bg-destructive/10 text-destructive',
    result == null && next && 'border-primary bg-primary/10 text-foreground',
    result == null && !next && 'border-border/60 bg-background text-foreground',
  )

export function AxisPointsQuestion({
  question,
  answer,
  onChange,
  disabled,
  checkResult,
  t,
}: AxisPointsQuestionProps) {
  const targets = question.answer.points
  const snap = snapOf(question.answer)
  const bounds = useMemo(() => resolveViewport(question.axis), [question.axis])
  const marked = useMemo(() => readMarkedPoints(answer, targets.length), [answer, targets.length])
  const check = useMemo(
    () => (checkResult && marked.some(Boolean) ? checkMarks(targets, marked) : null),
    [checkResult, marked, targets],
  )
  // The slot the next tap fills: the one the student picked, else the first empty one.
  const [picked, setPicked] = useState<number | null>(null)
  const next = disabled ? -1 : (picked ?? marked.findIndex((point) => !point))

  const slots = useMemo<MarkSlot[]>(
    () =>
      targets.map((target, i) => ({
        name: target.label?.trim() || undefined,
        point: marked[i],
        result: check?.results[i] ?? null,
      })),
    [targets, marked, check],
  )

  const save = (points: Array<PlanePoint | null>) => onChange({ type: 'points', points })
  const setSlot = (slot: number, point: PlanePoint | null) =>
    save(marked.map((current, i) => (i === slot ? point : current)))

  const place = (point: PlanePoint) => {
    if (next < 0) return
    setSlot(next, point)
    setPicked(null)
  }
  const remove = (slot: number) => {
    setSlot(slot, null)
    setPicked(slot)
  }

  const nextLabel = next >= 0 ? targets[next].label?.trim() : undefined
  const instruction = disabled
    ? null
    : next < 0
      ? t('axisMarkAdjust')
      : nextLabel
        ? t('axisMarkTap').replace('{label}', nextLabel)
        : t('axisMarkTapPoint')

  return (
    <div className="flex flex-col gap-content-gap">
      <GraphWithPrompt
        blockId={question.id}
        layout={question.layout || 'textRight'}
        prompt={question.prompt}
      >
        <MarkingBoard
          blockId={question.id}
          spec={question.axis}
          slots={slots}
          snap={snap}
          bounds={bounds}
          disabled={disabled}
          onPlace={place}
          onMove={setSlot}
          onRemove={remove}
        />
      </GraphWithPrompt>

      <div className="flex flex-wrap items-center gap-content-gap-xs" dir="ltr">
        {targets.map((target, i) => {
          const label = markLabel(target, i)
          const result = check?.results[i]
          return (
            <span
              key={i}
              className={cn(
                'inline-flex items-center rounded-full border-2 text-body-sm font-semibold transition-colors duration-normal',
                chipTone(result, i === next),
              )}
            >
              <button
                type="button"
                disabled={disabled}
                aria-pressed={i === next}
                aria-label={t('axisMarkPick').replace('{label}', label)}
                onClick={() => setPicked(i)}
                className="inline-flex items-center gap-1.5 px-3 py-1"
              >
                <span
                  aria-hidden
                  className={cn(
                    'h-2.5 w-2.5 rounded-full border-2 border-current',
                    marked[i] && 'bg-current',
                  )}
                />
                {label}
              </button>
              {marked[i] && !disabled && (
                <button
                  type="button"
                  aria-label={t('axisMarkRemove').replace('{label}', label)}
                  onClick={() => remove(i)}
                  className="pe-2 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </span>
          )
        })}
      </div>
      {instruction && <p className="text-body-sm text-muted-foreground">{instruction}</p>}

      {check && check.swapped.length > 0 && !checkResult?.isCorrect && (
        <StepFeedback tone="hint" text={t('axisNoteSwapped')} />
      )}
    </div>
  )
}
