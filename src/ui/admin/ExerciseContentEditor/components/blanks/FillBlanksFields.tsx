'use client'

import React from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { isChoiceBlank, type FillBlank } from '@/infra/math/blanks/blanks_match'
import { blankContexts, parseBlankPrompt } from '@/infra/math/blanks/blanks_prompt'
import {
  BLANK_MAX_CHOICES,
  addAnswer,
  addChoice,
  asChoices,
  asTyped,
  markRight,
  removeAnswer,
  removeChoice,
  replaceAt,
  rightChoice,
  setAnswer,
  setChoice,
} from './fillBlanks'

interface FillBlanksFieldsProps {
  blockId: string
  prompt: string
  blanks: FillBlank[]
  onChange: (blanks: FillBlank[]) => void
}

/** One row per ___ in the prompt: the answers it accepts, or its choices. */
export const FillBlanksFields: React.FC<FillBlanksFieldsProps> = ({
  blockId,
  prompt,
  blanks,
  onChange,
}) => {
  const contexts = blankContexts(prompt)
  const { nested } = parseBlankPrompt(prompt)
  const update = (index: number, blank: FillBlank) => onChange(replaceAt(blanks, index, blank))

  if (!blanks.length) {
    return (
      <p className="text-body-sm text-muted-foreground">
        Type ___ (three underscores) in the prompt wherever the student fills in. It works inside a
        formula too: $5 + ___ = 12$.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-content-gap">
      {nested.map((index) => (
        <span key={index} className="viewport-validation-error">
          Blank {index + 1} is inside {'{ }'} in a formula. Move it out of the fraction or root.
        </span>
      ))}
      {blanks.map((blank, index) => (
        <BlankRow
          key={index}
          name={`fill-blank-${blockId}-${index}`}
          index={index}
          context={contexts[index] ?? ''}
          blank={blank}
          onChange={(next) => update(index, next)}
        />
      ))}
    </div>
  )
}

interface BlankRowProps {
  name: string
  index: number
  context: string
  blank: FillBlank
  onChange: (blank: FillBlank) => void
}

function BlankRow({ name, index, context, blank, onChange }: BlankRowProps) {
  const choices = isChoiceBlank(blank)
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div className="flex flex-wrap items-center justify-between gap-content-gap-xs">
        <span className="text-body-sm">
          <strong>Blank {index + 1}</strong>{' '}
          <span dir="auto" className="text-muted-foreground">
            {context}
          </span>
        </span>
        <span role="radiogroup" className="flex items-center gap-content-gap-xs text-body-sm">
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name={`${name}-kind`}
              checked={!choices}
              onChange={() => onChange(asTyped(blank))}
            />
            Typed
          </label>
          <label className="flex items-center gap-1">
            <input
              type="radio"
              name={`${name}-kind`}
              checked={choices}
              onChange={() => onChange(asChoices(blank))}
            />
            Choices
          </label>
        </span>
      </div>
      {choices ? (
        <ChoiceList name={name} blank={blank} onChange={onChange} />
      ) : (
        <AnswerList blank={blank} onChange={onChange} />
      )}
    </div>
  )
}

function AnswerList({ blank, onChange }: Pick<BlankRowProps, 'blank' | 'onChange'>) {
  return (
    <div className="accepted-answers-list">
      {blank.acceptedAnswers.map((answer, i) => (
        <div key={i} className="accepted-answer-row">
          <input
            type="text"
            dir="auto"
            className="accepted-answer-input"
            value={answer}
            onChange={(e) => onChange(setAnswer(blank, i, e.target.value))}
            placeholder={i === 0 ? 'Answer' : 'Also accepted'}
          />
          <button
            type="button"
            className="accepted-answer-remove-btn"
            onClick={() => onChange(removeAnswer(blank, i))}
            disabled={blank.acceptedAnswers.length <= 1}
            title="Remove answer"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      <button
        type="button"
        className="accepted-answer-add-btn"
        onClick={() => onChange(addAnswer(blank))}
      >
        <Plus size={14} />
        <span>Also accept</span>
      </button>
    </div>
  )
}

function ChoiceList({ name, blank, onChange }: Pick<BlankRowProps, 'name' | 'blank' | 'onChange'>) {
  const choices = blank.choices ?? []
  const right = rightChoice(blank)
  return (
    <div className="accepted-answers-list">
      {choices.map((choice, i) => (
        <div key={i} className="accepted-answer-row">
          <input
            type="radio"
            name={`${name}-right`}
            checked={i === right}
            onChange={() => onChange(markRight(blank, i))}
            title="The right choice"
          />
          <input
            type="text"
            dir="auto"
            className="accepted-answer-input"
            value={choice}
            onChange={(e) => onChange(setChoice(blank, i, e.target.value))}
            placeholder={`Choice ${i + 1}`}
          />
          <button
            type="button"
            className="accepted-answer-remove-btn"
            onClick={() => onChange(removeChoice(blank, i))}
            disabled={choices.length <= 2}
            title="Remove choice"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {choices.length < BLANK_MAX_CHOICES && (
        <button
          type="button"
          className="accepted-answer-add-btn"
          onClick={() => onChange(addChoice(blank))}
        >
          <Plus size={14} />
          <span>Add choice</span>
        </button>
      )}
      <span className="text-body-xs text-muted-foreground">
        Mark the right choice with its circle.
      </span>
    </div>
  )
}
