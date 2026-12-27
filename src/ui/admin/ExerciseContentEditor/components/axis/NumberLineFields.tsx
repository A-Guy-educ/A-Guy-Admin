'use client'

import React from 'react'
import { Plus, Trash2 } from 'lucide-react'
import type { NumberFormat, NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import {
  keyOf,
  lineTicks,
  numberLatex,
  numberLineProblem,
  valueKey,
  type NumberLineAnswer,
} from '@/infra/math/numberline/numberline'
import { NumberLineAnswerView } from '@/ui/shared/exerciserenderer/blocks/NumberLineRenderer'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'

type LineAnswer = Pick<NumberLineAnswer, 'blanks' | 'marks'>

interface NumberLineFieldsProps {
  spec: NumberLineSpecV1
  /** Absent while the line is only a picture. */
  answer: NumberLineAnswer | undefined
  onChange: (spec: NumberLineSpecV1, answer: NumberLineAnswer | undefined) => void
}

const FORMATS: Array<{ value: NumberFormat; label: string }> = [
  { value: 'fraction', label: 'Fractions' },
  { value: 'mixed', label: 'Mixed numbers' },
  { value: 'decimal', label: 'Decimals' },
]

// Admin has no Tailwind: styles are inline, from Payload's theme variables.
const COLUMN: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 6 }
const SUCCESS = 'var(--theme-success-500)'
const TICK_STYLES: Record<'number' | 'box' | 'hidden', React.CSSProperties> = {
  number: { border: '1px solid var(--theme-elevation-200)' },
  box: { border: `2px dashed ${SUCCESS}`, color: SUCCESS },
  hidden: {
    border: '1px solid var(--theme-elevation-150)',
    color: 'var(--theme-elevation-400)',
    textDecoration: 'line-through',
  },
}

type TickState = 'number' | 'box' | 'hidden'
const NEXT_STATE: Record<TickState, TickState> = { number: 'box', box: 'hidden', hidden: 'number' }
const STATE_NAMES: Record<TickState, string> = {
  number: 'shows its number',
  box: 'a box to fill in',
  hidden: 'no number',
}

/** A question needs a box or a number to place; with neither the line is a picture. */
const asAnswer = (answer: LineAnswer): NumberLineAnswer | undefined =>
  answer.blanks.length || answer.marks.length ? { kind: 'numberLine', ...answer } : undefined

/**
 * A number line's start, end, step and number format; each tick's number,
 * box or blank; and the numbers the student places. Live check and preview.
 */
export const NumberLineFields: React.FC<NumberLineFieldsProps> = ({ spec, answer, onChange }) => {
  const current: LineAnswer = answer ?? { blanks: [], marks: [] }
  const line = lineTicks(spec)
  const problem = numberLineProblem(spec, asAnswer(current))
  const hidden = new Set((spec.hidden ?? []).map(keyOf))
  const boxes = new Set(current.blanks.map(keyOf))

  const update = (nextSpec: NumberLineSpecV1, nextAnswer: LineAnswer) =>
    onChange(nextSpec, asAnswer(nextAnswer))

  /** Change start, end or step, dropping ticks the new line no longer has. */
  const setRange = (change: Partial<Pick<NumberLineSpecV1, 'min' | 'max' | 'step'>>) => {
    const nextSpec = { ...spec, ...change }
    const next = lineTicks(nextSpec)
    if (!next.ok) return update(nextSpec, current)
    const keys = new Set(next.ticks.map(valueKey))
    const kept = (list: string[]) => list.filter((text) => keys.has(keyOf(text) ?? ''))
    update(
      { ...nextSpec, hidden: kept(spec.hidden ?? []) },
      { ...current, blanks: kept(current.blanks) },
    )
  }

  const cycleTick = (key: string) => {
    const state: TickState = boxes.has(key) ? 'box' : hidden.has(key) ? 'hidden' : 'number'
    const next = NEXT_STATE[state]
    const without = (list: string[]) => list.filter((text) => keyOf(text) !== key)
    update(
      {
        ...spec,
        hidden:
          next === 'hidden' ? [...without(spec.hidden ?? []), key] : without(spec.hidden ?? []),
      },
      {
        ...current,
        blanks: next === 'box' ? [...without(current.blanks), key] : without(current.blanks),
      },
    )
  }

  const setMarks = (marks: string[]) => update(spec, { ...current, marks })

  return (
    <div style={COLUMN}>
      <div className="panel-item-row" dir="ltr">
        {(['min', 'max', 'step'] as const).map((field) => (
          <div key={field} className="panel-field">
            <span className="panel-field-label">
              {{ min: 'Start', max: 'End', step: 'Step' }[field]}
            </span>
            <input
              type="text"
              className="panel-field-input"
              style={{ width: 64 }}
              value={spec[field]}
              onChange={(e) => setRange({ [field]: e.target.value })}
            />
          </div>
        ))}
        <div className="panel-field">
          <span className="panel-field-label">Numbers as</span>
          <select
            className="panel-field-select"
            value={spec.format ?? 'fraction'}
            onChange={(e) => update({ ...spec, format: e.target.value as NumberFormat }, current)}
          >
            {FORMATS.map((format) => (
              <option key={format.value} value={format.value}>
                {format.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {line.ok && (
        <div style={COLUMN}>
          <span className="panel-field-label">
            Click a tick: number → box to fill in → no number
          </span>
          <div dir="ltr" style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {line.ticks.map((tick) => {
              const key = valueKey(tick)
              const state: TickState = boxes.has(key)
                ? 'box'
                : hidden.has(key)
                  ? 'hidden'
                  : 'number'
              return (
                <button
                  key={key}
                  type="button"
                  title={STATE_NAMES[state]}
                  aria-label={`Tick ${key}: ${STATE_NAMES[state]}`}
                  onClick={() => cycleTick(key)}
                  style={{
                    minWidth: 40,
                    padding: '2px 6px',
                    borderRadius: 6,
                    background: 'var(--theme-elevation-0)',
                    cursor: 'pointer',
                    ...TICK_STYLES[state],
                  }}
                >
                  <MathMarkdown content={`$${numberLatex(tick, spec.format)}$`} />
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div style={COLUMN}>
        <span className="panel-field-label">Numbers the student places on the line</span>
        <div className="panel-items-list">
          {current.marks.map((mark, index) => (
            <div key={index} className="panel-item-row" dir="ltr">
              <input
                type="text"
                className="panel-field-input"
                style={{ width: 80 }}
                placeholder="1/3"
                value={mark}
                onChange={(e) =>
                  setMarks(current.marks.map((m, i) => (i === index ? e.target.value : m)))
                }
              />
              <button
                type="button"
                className="panel-remove-btn"
                aria-label={`Remove number ${index + 1}`}
                onClick={() => setMarks(current.marks.filter((_, i) => i !== index))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="panel-add-btn"
          onClick={() => setMarks([...current.marks, ''])}
        >
          <Plus size={14} />
          <span>Add a number to place</span>
        </button>
      </div>

      {problem ? (
        <span className="viewport-validation-error">{problem}</span>
      ) : (
        <span style={{ color: SUCCESS }}>
          {answer
            ? 'A placed number is right on its own tick, or anywhere between the two ticks around it. Answers show in green; students see empty boxes.'
            : 'Mark a tick as a box, or add a number to place, to make this a question.'}
        </span>
      )}

      <div style={{ border: '1px solid var(--theme-elevation-150)', borderRadius: 12 }}>
        <NumberLineAnswerView spec={spec} answer={answer} />
      </div>
    </div>
  )
}
