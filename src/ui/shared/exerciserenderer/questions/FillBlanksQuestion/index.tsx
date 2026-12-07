/**
 * Fill-in question: the prompt with an input box or a dropdown at each ___.
 * After Check, each blank shows whether it is right.
 */

'use client'

import { createContext, useContext, useMemo } from 'react'
import type { Components } from 'react-markdown'
import { Check, X } from 'lucide-react'
import { checkBlanks, isChoiceBlank, type FillBlank } from '@/infra/math/blanks/blanks_match'
import { blankMarkdown } from '@/infra/math/blanks/blanks_prompt'
import { preprocessNewlines } from '@/infra/utils/textPreprocessing'
import { cn } from '@/infra/utils/ui'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/ui/shared/components/select'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { MediaAttachments } from '../../components/MediaAttachments'
import type { CheckResult, QuestionFreeResponseBlock, UserAnswer } from '../../types'
import { readBlankValues } from '../../utils/answerChecking'
import { blankToken, remarkBlanks } from './remark-blanks'

interface BlanksState {
  blanks: FillBlank[]
  values: string[]
  results: boolean[] | null
  disabled: boolean
  onValue: (index: number, value: string) => void
  t: (key: string) => string
}

const BlanksContext = createContext<BlanksState | null>(null)

const tone = (result: boolean | undefined) =>
  cn(
    result === true && 'border-success bg-success/10',
    result === false && 'border-destructive bg-destructive/10',
    result === undefined &&
      'border-[hsl(var(--tab-ask)/0.4)] bg-[hsl(var(--tab-ask)/0.04)] focus:border-[hsl(var(--tab-ask))] focus:outline-none',
  )

const MAX_WIDTH_CH = 24

/** One blank, rendered where markdown had its token. Reads its state from context. */
function BlankSlot({ 'data-blank': at }: { 'data-blank'?: number | string }) {
  const state = useContext(BlanksContext)
  const index = Number(at)
  const blank = state?.blanks[index]
  if (!state || !blank) return null
  const value = state.values[index] ?? ''
  const result = state.results?.[index]
  const label = state.t('blankLabel').replace('{n}', String(index + 1))

  const field = isChoiceBlank(blank) ? (
    <Select
      value={value || undefined}
      onValueChange={(next) => state.onValue(index, next)}
      disabled={state.disabled}
    >
      <SelectTrigger
        aria-label={label}
        className={cn(
          'inline-flex h-auto w-auto min-w-[6rem] gap-1 rounded-md border-2 px-2 py-0.5 text-body-md',
          tone(result),
        )}
      >
        <SelectValue placeholder={state.t('blankChoose')} />
      </SelectTrigger>
      <SelectContent>
        {blank.choices?.map((choice) => (
          <SelectItem key={choice} value={choice}>
            <MathMarkdown content={choice} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ) : (
    <input
      type="text"
      dir="auto"
      value={value}
      aria-label={label}
      readOnly={state.disabled}
      onChange={(e) => state.onValue(index, e.target.value)}
      style={{ width: `${Math.min(MAX_WIDTH_CH, Math.max(4, value.length + 2))}ch` }}
      className={cn(
        'max-w-full rounded-md border-2 px-2 py-0.5 text-center text-body-md transition-colors duration-normal',
        tone(result),
      )}
    />
  )

  return (
    <span className="mx-1 inline-flex items-center gap-0.5 align-baseline">
      {field}
      {result === true && <Check className="h-4 w-4 shrink-0 text-success" aria-hidden />}
      {result === false && <X className="h-4 w-4 shrink-0 text-destructive" aria-hidden />}
    </span>
  )
}

// Stable across renders, so typing in a blank never remounts it.
const REMARK_PLUGINS = [remarkBlanks]
const COMPONENTS = { 'fill-blank': BlankSlot } as unknown as Components

interface FillBlanksQuestionProps {
  question: QuestionFreeResponseBlock
  answer: UserAnswer
  onChange: (answer: UserAnswer) => void
  disabled: boolean
  checkResult: CheckResult | null
  t: (key: string) => string
}

export function FillBlanksQuestion({
  question,
  answer,
  onChange,
  disabled,
  checkResult,
  t,
}: FillBlanksQuestionProps) {
  const blanks = question.answer.blanks ?? []
  const saved = readBlankValues(answer)
  const values = blanks.map((_, i) => saved[i] ?? '')
  const filled = values.some((value) => value.trim())
  const results = checkResult && filled ? checkBlanks(blanks, values) : null

  const markdown = useMemo(
    () => preprocessNewlines(blankMarkdown(question.prompt.value, blankToken)),
    [question.prompt.value],
  )

  const state: BlanksState = {
    blanks,
    values,
    results,
    disabled,
    onValue: (index, value) =>
      onChange({ type: 'blanks', values: values.map((v, i) => (i === index ? value : v)) }),
    t,
  }

  return (
    <div className="rounded-2xl border border-border/40 bg-background/60 dark:bg-card dark:border-border/60 dark:shadow-card p-content-gap">
      <div
        className="w-8 h-1 rounded-full mb-3"
        style={{ backgroundColor: 'hsl(var(--tab-ask))' }}
      />
      <BlanksContext.Provider value={state}>
        <MathMarkdown
          content={markdown}
          className="rich-text-content text-body-md font-medium text-foreground leading-loose"
          remarkPlugins={REMARK_PLUGINS}
          components={COMPONENTS}
        />
      </BlanksContext.Provider>
      <MediaAttachments mediaIds={question.prompt.mediaIds} />
    </div>
  )
}
