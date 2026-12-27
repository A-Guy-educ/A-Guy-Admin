import React from 'react'
import { cn } from '@/infra/utils/ui'
import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'
import type { EquationOperation } from '@/infra/math/equation/equation_types'
import { HintLink } from '../shared/HintLink'
import { NAMED_MOVES, REWRITE_LABEL_KEYS, TYPE_PROMPT_KEYS } from './equationLabels'

interface EquationTypingControlsProps {
  level: IndependenceLevel
  /** The move being written out, if one was picked. */
  picked: EquationOperation | null
  onCheck: () => void
  onChangeMove: () => void
  onPick: (operation: EquationOperation) => void
  onHint: () => void
  t: (key: string) => string
}

/**
 * Under the line being written: what to fill in, the moves picked by name at
 * level 4 (opening brackets, factoring…), and the check button.
 */
export function EquationTypingControls(props: EquationTypingControlsProps) {
  const { level, picked, onCheck, onChangeMove, onPick, onHint, t } = props
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div className="flex items-center justify-between gap-content-gap-xs">
        <p className="text-body-sm font-semibold text-foreground">{t(TYPE_PROMPT_KEYS[level])}</p>
        <HintLink onClick={onHint} t={t} />
      </div>
      {level === 4 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-body-xs text-muted-foreground">{t('equationNamedMoves')}</span>
          {NAMED_MOVES.map((operation) => {
            const active = picked?.kind === operation.kind
            return (
              <button
                key={operation.kind}
                type="button"
                aria-pressed={active}
                onClick={() => (active ? onChangeMove() : onPick(operation))}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-body-xs transition-colors duration-normal',
                  active
                    ? 'border-destructive/40 bg-destructive/5 text-destructive'
                    : 'border-border bg-background text-muted-foreground hover:border-primary/30',
                )}
              >
                {t(REWRITE_LABEL_KEYS[operation.kind] ?? operation.kind)}
              </button>
            )
          })}
        </div>
      )}
      <div className="flex gap-content-gap-xs">
        <button
          type="button"
          onClick={onCheck}
          className="min-h-10 flex-1 rounded-lg bg-primary px-3 text-body-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors duration-normal"
        >
          {t('equationCheckLine')}
        </button>
        {picked && level < 4 && (
          <button
            type="button"
            onClick={onChangeMove}
            className="min-h-10 rounded-lg border border-border bg-background px-3 text-body-sm text-muted-foreground hover:bg-muted transition-colors duration-normal"
          >
            {t('equationChangeMove')}
          </button>
        )}
      </div>
    </div>
  )
}
