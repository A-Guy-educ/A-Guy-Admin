import React from 'react'
import { cn } from '@/infra/utils/ui'
import {
  INDEPENDENCE_LEVELS,
  LEVEL_UP_AFTER,
  type LevelProgress,
  type IndependenceLevel,
} from '@/infra/math/equation/equation_independence'
import { LEVEL_KEYS } from './equationLabels'

interface IndependenceBarProps {
  progress: LevelProgress
  onSelect: (level: IndependenceLevel) => void
  t: (key: string) => string
}

/** The four levels (the student may pick one) and how close the next level is. */
export function IndependenceBar({ progress, onSelect, t }: IndependenceBarProps) {
  const filled = progress.level === 4 ? 1 : Math.min(1, progress.clean / LEVEL_UP_AFTER)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-body-xs font-semibold text-muted-foreground">
        {t('equationLevelTitle')}
      </span>
      <div className="grid grid-cols-4 gap-1.5">
        {INDEPENDENCE_LEVELS.map((level) => {
          const active = level === progress.level
          return (
            <button
              key={level}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(level)}
              className={cn(
                'flex min-h-10 flex-col items-center justify-center rounded-lg border px-0.5 py-1 transition-colors duration-normal',
                active
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border bg-background text-muted-foreground hover:border-primary/30',
              )}
            >
              <span className="text-body-md font-bold leading-none">{level}</span>
              <span className="text-body-xs leading-tight">{t(LEVEL_KEYS[level])}</span>
            </button>
          )
        })}
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-primary transition-all duration-normal"
          style={{ width: `${filled * 100}%` }}
        />
      </div>
    </div>
  )
}
