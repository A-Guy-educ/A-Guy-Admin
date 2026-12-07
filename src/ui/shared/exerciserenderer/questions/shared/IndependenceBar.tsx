import React from 'react'
import { cn } from '@/infra/utils/ui'
import {
  LEVEL_UP_AFTER,
  type IndependenceLevel,
  type LevelProgress,
} from '@/infra/math/equation/equation_independence'

interface IndependenceBarProps {
  progress: LevelProgress
  /** The block's levels in order, each with its i18n key. */
  levels: Array<{ level: IndependenceLevel; key: string }>
  onSelect: (level: IndependenceLevel) => void
  t: (key: string) => string
}

/** The levels (the student may pick one) and how close the next level is. */
export function IndependenceBar({ progress, levels, onSelect, t }: IndependenceBarProps) {
  const top = levels[levels.length - 1]?.level
  const filled = progress.level === top ? 1 : Math.min(1, progress.clean / LEVEL_UP_AFTER)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-body-xs font-semibold text-muted-foreground">
        {t('equationLevelTitle')}
      </span>
      <div className={cn('grid gap-1.5', levels.length === 3 ? 'grid-cols-3' : 'grid-cols-4')}>
        {levels.map(({ level, key }) => {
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
              <span className="text-body-xs leading-tight">{t(key)}</span>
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
