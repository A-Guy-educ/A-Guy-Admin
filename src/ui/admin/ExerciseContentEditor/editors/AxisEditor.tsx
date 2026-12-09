'use client'

import React, { useMemo } from 'react'
import type { QuestionAxisBlock, GraphLayout } from '@/server/payload/collections/Exercises/types'
import { resolveViewport } from '@/infra/utils/graphics/viewport-utils'
import { MarkPointsPanel } from '../components/axis/MarkPointsPanel'
import { AxisSpecEditor } from './AxisSpecEditor'
import { InlineRichTextEditor } from './InlineRichTextEditor'

interface AxisEditorProps {
  block: QuestionAxisBlock
  onChange: (block: QuestionAxisBlock) => void
}

export const AxisEditor: React.FC<AxisEditorProps> = ({ block, onChange }) => {
  const bounds = useMemo(() => resolveViewport(block.axis), [block.axis])
  const marking = block.answer?.kind === 'points' ? block.answer : undefined
  return (
    <div className="axis-editor">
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
        <label className="question-editor-label">Prompt</label>
        <InlineRichTextEditor
          value={block.prompt}
          onChange={(prompt) => onChange({ ...block, prompt })}
          placeholder="Enter your axis/graph question..."
        />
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
          onChange={(axis) => onChange({ ...block, axis })}
          answerPoints={marking?.points}
        />
      </div>
    </div>
  )
}
