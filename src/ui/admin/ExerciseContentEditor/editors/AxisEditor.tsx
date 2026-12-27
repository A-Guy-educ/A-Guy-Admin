'use client'

import React, { useMemo } from 'react'
import type { AxisSpecV1 } from '@/infra/contracts/graphics/axis.v1'
import type {
  GraphLayout,
  PlaneAxisBlock,
  QuestionAxisBlock,
} from '@/server/payload/collections/Exercises/types'
import { DEFAULT_NUMBER_LINE, DEFAULT_PLANE } from '@/server/payload/collections/Exercises/defaults'
import { resolveViewport } from '@/infra/utils/graphics/viewport-utils'
import { MarkPointsPanel } from '../components/axis/MarkPointsPanel'
import { NumberLineFields } from '../components/axis/NumberLineFields'
import { AxisSpecEditor } from './AxisSpecEditor'
import { InlineRichTextEditor } from './InlineRichTextEditor'

interface AxisEditorProps {
  block: QuestionAxisBlock
  onChange: (block: QuestionAxisBlock) => void
}

const KINDS = [
  { kind: 'cartesian', label: 'Coordinate plane' },
  { kind: 'numberLine', label: 'Number line' },
] as const

export const AxisEditor: React.FC<AxisEditorProps> = ({ block, onChange }) => {
  const { axis } = block
  // Switching starts the new kind afresh: its answer would not fit the other one.
  const setKind = (kind: (typeof KINDS)[number]['kind']) => {
    if (kind === axis.kind) return
    onChange(
      kind === 'numberLine'
        ? { ...block, axis: DEFAULT_NUMBER_LINE(), answer: undefined, layout: 'textAbove' }
        : { ...block, axis: DEFAULT_PLANE(), answer: undefined, layout: 'textRight' },
    )
  }

  return (
    <div className="axis-editor">
      <div className="question-editor-section">
        <div role="radiogroup" style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
          {KINDS.map((option) => (
            <label key={option.kind} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                type="radio"
                name={`axis-kind-${block.id}`}
                checked={axis.kind === option.kind}
                onChange={() => setKind(option.kind)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </div>

      <div className="question-editor-section">
        <label className="question-editor-label">Prompt</label>
        <InlineRichTextEditor
          value={block.prompt}
          onChange={(prompt) => onChange({ ...block, prompt })}
          placeholder="Enter your axis/graph question..."
        />
      </div>

      {axis.kind === 'numberLine' ? (
        <div className="question-editor-section">
          <label className="question-editor-label">Number line</label>
          <NumberLineFields
            spec={axis}
            answer={block.answer?.kind === 'numberLine' ? block.answer : undefined}
            onChange={(spec, answer) => onChange({ ...block, axis: spec, answer })}
          />
        </div>
      ) : (
        <PlaneFields block={{ ...block, axis }} onChange={onChange} />
      )}
    </div>
  )
}

/** Display size, layout, points to mark and the board itself. */
const PlaneFields: React.FC<{
  block: PlaneAxisBlock
  onChange: (block: QuestionAxisBlock) => void
}> = ({ block, onChange }) => {
  const bounds = useMemo(() => resolveViewport(block.axis), [block.axis])
  const marking = block.answer?.kind === 'points' ? block.answer : undefined
  return (
    <>
      <div className="question-editor-section">
        <div className="canvas-config-row">
          <div className="panel-field">
            <span className="panel-field-label">Display Size</span>
            <select
              className="panel-field-select"
              value={block.displaySize || 'full'}
              onChange={(e) =>
                onChange({
                  ...block,
                  displaySize: e.target.value as 'xsmall' | 'small' | 'medium' | 'large' | 'full',
                })
              }
            >
              <option value="xsmall">25%</option>
              <option value="small">33%</option>
              <option value="medium">50%</option>
              <option value="large">75%</option>
              <option value="full">100%</option>
            </select>
          </div>
        </div>
      </div>

      <div className="question-editor-section">
        <label className="question-editor-label">Layout</label>
        <select
          className="w-full p-2 border border-input rounded-md bg-background text-foreground"
          value={block.layout || 'textRight'}
          onChange={(e) => onChange({ ...block, layout: e.target.value as GraphLayout })}
        >
          <option value="textAbove">Text Above, Graph Below</option>
          <option value="textBelow">Text Below, Graph Above</option>
          <option value="textLeft">Text Left, Graph Right</option>
          <option value="textRight">Text Right, Graph Left</option>
        </select>
      </div>

      <div className="question-editor-section">
        <label className="question-editor-label">Answer</label>
        <MarkPointsPanel
          answer={marking}
          bounds={bounds}
          onChange={(answer) => onChange({ ...block, answer })}
        />
      </div>

      <div className="question-editor-section">
        <AxisSpecEditor
          canvasId={`axis-canvas-${block.id}`}
          spec={block.axis}
          onChange={(axis: AxisSpecV1) => onChange({ ...block, axis })}
          answerPoints={marking?.points}
        />
      </div>
    </>
  )
}
