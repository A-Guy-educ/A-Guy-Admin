'use client'

import React from 'react'
import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'

interface IndependenceSettings {
  startLevel?: IndependenceLevel
  optionCount?: 2 | 3
  autoLevel?: boolean
}

interface IndependenceFieldsProps<T extends IndependenceSettings> {
  block: T
  /** The block's levels in order, with what the student does at each. */
  levels: Array<{ level: IndependenceLevel; name: string }>
  onChange: (block: T) => void
}

/**
 * How much the student writes alone: the start level (for a student with no
 * saved level yet), options per step, and moving up or down automatically.
 */
export function IndependenceFields<T extends IndependenceSettings>({
  block,
  levels,
  onChange,
}: IndependenceFieldsProps<T>) {
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <label className="flex flex-col gap-1">
        <span>Start level</span>
        <select
          value={block.startLevel ?? 1}
          onChange={(e) =>
            onChange({ ...block, startLevel: Number(e.target.value) as IndependenceLevel })
          }
        >
          {levels.map(({ level, name }) => (
            <option key={level} value={level}>
              {level} · {name}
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
}
