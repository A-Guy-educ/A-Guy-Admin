'use client'

import React from 'react'
import { ALGEBRA_TECHNIQUE_NAMES, type AlgebraTechnique } from '@/infra/math/algebra/algebra_types'
import type { QuestionAlgebraBlock } from '@/server/payload/collections/Exercises/types'
import { AlgebraSourceField } from '../components/algebra/AlgebraSourceField'
import { IndependenceFields } from '../components/IndependenceFields'
import { InlineRichTextEditor } from './InlineRichTextEditor'
import { HintSolutionPanel } from './HintSolutionPanel'
import { NotebookToggle } from './NotebookToggle'

interface AlgebraEditorProps {
  block: QuestionAlgebraBlock
  onChange: (block: QuestionAlgebraBlock) => void
}

const TECHNIQUES: Array<{ value: AlgebraTechnique; help: string; example: string }> = [
  {
    value: 'expand',
    help: 'Multiply out each bracket, then combine like terms.',
    example: '3(x - 2) + 2(x + 1)',
  },
  {
    value: 'factor',
    help: 'Take out the greatest common factor.',
    example: '6x^2 + 9x',
  },
  {
    value: 'reduce',
    help: 'Take out common factors above and below, then cancel.',
    example: '\\frac{2x + 4}{3x + 6}',
  },
  {
    value: 'order',
    help: 'Compute one operation at a time: brackets, powers, × and ÷, then + and −.',
    example: '3 + 4 \\times 2 - 5',
  },
]

const ALGEBRA_LEVELS = [
  { level: 1 as const, name: 'Choose the next step' },
  { level: 2 as const, name: 'Complete the blank in the next line' },
  { level: 3 as const, name: 'Write the whole next line' },
]

/** Switching technique swaps an untouched example for the new technique's one. */
function withTechnique(block: QuestionAlgebraBlock, technique: AlgebraTechnique) {
  const isExample = TECHNIQUES.some((t) => t.example === block.source)
  const example = TECHNIQUES.find((t) => t.value === technique)?.example ?? block.source
  return { ...block, technique, source: isExample ? example : block.source }
}

export const AlgebraEditor: React.FC<AlgebraEditorProps> = ({ block, onChange }) => (
  <div className="algebra-editor">
    <div className="question-editor-section">
      <label className="question-editor-label">Prompt (optional)</label>
      <InlineRichTextEditor
        value={block.prompt}
        onChange={(prompt) => onChange({ ...block, prompt })}
        placeholder="Simplify..."
      />
    </div>

    <div className="question-editor-section">
      <label className="question-editor-label">Technique</label>
      <div role="radiogroup" className="flex flex-col gap-content-gap-xs">
        {TECHNIQUES.map((option) => (
          <label key={option.value} className="flex items-start gap-content-gap-xs">
            <input
              type="radio"
              name={`algebra-technique-${block.id}`}
              checked={block.technique === option.value}
              onChange={() => onChange(withTechnique(block, option.value))}
            />
            <span>
              <strong>{ALGEBRA_TECHNIQUE_NAMES[option.value]}</strong> — {option.help}
            </span>
          </label>
        ))}
      </div>
    </div>

    <div className="question-editor-section">
      <label className="question-editor-label">Expression</label>
      <AlgebraSourceField
        value={block.source}
        technique={block.technique}
        onChange={(source) => onChange({ ...block, source })}
      />
    </div>

    <div className="question-editor-section">
      <label className="question-editor-label">Independence</label>
      <IndependenceFields block={block} levels={ALGEBRA_LEVELS} onChange={onChange} />
    </div>

    <div className="question-editor-section">
      <NotebookToggle
        value={block.showNotebook ?? false}
        onChange={(value) => onChange({ ...block, showNotebook: value })}
      />
    </div>

    <div className="question-editor-section">
      <HintSolutionPanel
        hint={block.hint}
        solution={block.solution}
        fullSolution={block.fullSolution}
        blockId={block.id}
        onChange={(field, value) => onChange({ ...block, [field]: value })}
        onBatchChange={(fields) => onChange({ ...block, ...fields })}
      />
    </div>
  </div>
)
