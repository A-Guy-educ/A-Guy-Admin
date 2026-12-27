'use client'

import React from 'react'
import { countBlanks } from '@/infra/math/blanks/blanks_prompt'
import type {
  InlineRichText,
  QuestionFreeResponseBlock,
} from '@/server/payload/collections/Exercises/types'
import { FillBlanksFields } from '../components/blanks/FillBlanksFields'
import { fitBlanks, withBlanks } from '../components/blanks/fillBlanks'
import { AttachmentEditor } from './AttachmentEditor'
import { InlineRichTextEditor } from './InlineRichTextEditor'
import { HintSolutionPanel } from './HintSolutionPanel'
import { NotebookToggle } from './NotebookToggle'
import { Plus, Trash2 } from 'lucide-react'

interface FreeResponseEditorProps {
  block: QuestionFreeResponseBlock
  onChange: (block: QuestionFreeResponseBlock) => void
}

const ANSWER_MODES = [
  { blanks: false, name: 'Open answer', help: 'the student writes an answer below the question' },
  {
    blanks: true,
    name: 'Fill in the blanks',
    help: 'the student fills each ___ in the prompt, by typing or from a list',
  },
] as const

export const FreeResponseEditor: React.FC<FreeResponseEditorProps> = ({ block, onChange }) => {
  const blanks = block.answer.blanks

  const handlePromptChange = (prompt: InlineRichText) =>
    onChange(
      blanks
        ? withBlanks({ ...block, prompt }, fitBlanks(blanks, countBlanks(prompt.value)))
        : { ...block, prompt },
    )

  const handleModeChange = (toBlanks: boolean) =>
    onChange(
      toBlanks
        ? withBlanks(block, fitBlanks([], countBlanks(block.prompt.value)))
        : { ...block, answer: { acceptedAnswers: block.answer.acceptedAnswers } },
    )

  const handleAnswerChange = (index: number, value: string) => {
    const newAnswers = [...block.answer.acceptedAnswers]
    newAnswers[index] = value
    onChange({ ...block, answer: { ...block.answer, acceptedAnswers: newAnswers } })
  }

  const handleAddAnswer = () => {
    onChange({
      ...block,
      answer: { ...block.answer, acceptedAnswers: [...block.answer.acceptedAnswers, ''] },
    })
  }

  const handleRemoveAnswer = (index: number) => {
    if (block.answer.acceptedAnswers.length <= 1) return
    const newAnswers = block.answer.acceptedAnswers.filter((_, i) => i !== index)
    onChange({ ...block, answer: { ...block.answer, acceptedAnswers: newAnswers } })
  }

  return (
    <div className="free-response-editor">
      <div className="question-editor-section">
        <label className="question-editor-label">Prompt</label>
        <InlineRichTextEditor
          value={block.prompt}
          onChange={handlePromptChange}
          placeholder={blanks ? 'Dani has ___ apples.' : 'Enter your free response question...'}
        />
      </div>

      <div className="question-editor-section">
        <label className="question-editor-label">Answer</label>
        <div role="radiogroup" className="flex flex-col gap-content-gap-xs">
          {ANSWER_MODES.map((mode) => (
            <label key={mode.name} className="flex items-start gap-content-gap-xs">
              <input
                type="radio"
                name={`free-response-mode-${block.id}`}
                checked={!!blanks === mode.blanks}
                onChange={() => handleModeChange(mode.blanks)}
              />
              <span>
                <strong>{mode.name}</strong> — {mode.help}
              </span>
            </label>
          ))}
        </div>
      </div>

      {blanks ? (
        <div className="question-editor-section">
          <label className="question-editor-label">Blanks</label>
          <FillBlanksFields
            blockId={block.id}
            prompt={block.prompt.value}
            blanks={blanks}
            onChange={(next) => onChange(withBlanks(block, next))}
          />
        </div>
      ) : (
        <div className="question-editor-section">
          <label className="question-editor-label">Accepted Answers</label>
          <div className="accepted-answers-list">
            {block.answer.acceptedAnswers.map((answer, index) => (
              <div key={index} className="accepted-answer-row">
                <input
                  type="text"
                  className="accepted-answer-input"
                  value={answer}
                  onChange={(e) => handleAnswerChange(index, e.target.value)}
                  placeholder={`Answer ${index + 1}`}
                />
                <button
                  type="button"
                  className="accepted-answer-remove-btn"
                  onClick={() => handleRemoveAnswer(index)}
                  disabled={block.answer.acceptedAnswers.length <= 1}
                  title="Remove answer"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <button type="button" className="accepted-answer-add-btn" onClick={handleAddAnswer}>
            <Plus size={14} />
            <span>Add Answer</span>
          </button>
        </div>
      )}

      <div className="question-editor-section">
        <AttachmentEditor
          blockId={block.id}
          attachment={block.attachment}
          onChange={(attachment) => {
            if (attachment === undefined) {
              const { attachment: _omit, ...rest } = block
              onChange(rest as QuestionFreeResponseBlock)
            } else {
              onChange({ ...block, attachment })
            }
          }}
        />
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
}
