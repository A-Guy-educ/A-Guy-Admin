'use client'

import React from 'react'
import {
  INDEPENDENCE_LEVELS,
  type IndependenceLevel,
} from '@/infra/math/equation/equation_independence'
import type { QuestionEquationBlock } from '@/server/payload/collections/Exercises/types'

interface EquationIndependenceFieldsProps {
  block: QuestionEquationBlock
  onChange: (block: QuestionEquationBlock) => void
}

const LEVEL_NAMES: Record<IndependenceLevel, string> = {
  1: '1 · Choose a move (the sides are filled in)',
  2: '2 · Choose a move, write the right side',
  3: '3 · Choose a move, write both sides',
  4: '4 · Write the move and both sides',
}

/**
 * Dynamic-mode settings for how much the student writes alone. The start
 * level only applies to a student with no saved level yet.
 */
export const EquationIndependenceFields: React.FC<EquationIndependenceFieldsProps> = ({
  block,
  onChange,
}) => (
  <div className="flex flex-col gap-content-gap-xs">
    <label className="flex flex-col gap-1">
      <span>Start level</span>
      <select
        value={block.startLevel ?? 1}
        onChange={(e) =>
          onChange({ ...block, startLevel: Number(e.target.value) as IndependenceLevel })
        }
      >
        {INDEPENDENCE_LEVELS.map((level) => (
          <option key={level} value={level}>
            {LEVEL_NAMES[level]}
          </option>
        ))}
      </select>
    </label>
    <label className="flex flex-col gap-1">
      <span>Options per step</span>
      <select
        value={block.optionCount ?? 3}
        onChange={(e) => onChange({ ...block, optionCount: e.target.value === '2' ? 2 : 3 })}
      >
        <option value={3}>3 options</option>
        <option value={2}>2 options</option>
      </select>
    </label>
    <label className="flex items-center gap-content-gap-xs">
      <input
        type="checkbox"
        checked={block.autoLevel ?? true}
        onChange={(e) => onChange({ ...block, autoLevel: e.target.checked })}
      />
      <span>
        Move the student up after 2 clean steps and down after 3 steps with hints or mistakes
      </span>
    </label>
  </div>
)
