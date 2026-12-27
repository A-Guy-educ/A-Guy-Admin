import React from 'react'
import { cn } from '@/infra/utils/ui'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { operationLatex } from '@/infra/math/equation/equation_latex'
import type { EquationOperation, Letter } from '@/infra/math/equation/equation_types'
import { HintLink } from '../shared/HintLink'
import { REWRITE_LABEL_KEYS } from './equationLabels'

interface EquationOptionButtonsProps {
  options: EquationOperation[]
  onChoose: (operation: EquationOperation) => void
  onHint: () => void
  /** The unknown's letter, y in the second part of a system. */
  letter?: Letter
  t: (key: string) => string
}

/** The option row: math labels for both-sides moves, text for rewrites. */
export function EquationOptionButtons({
  options,
  onChoose,
  onHint,
  letter,
  t,
}: EquationOptionButtonsProps) {
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div className="flex items-center justify-between gap-content-gap-xs">
        <p className="text-body-md font-semibold text-foreground">{t('equationPrompt')}</p>
        <HintLink onClick={onHint} t={t} />
      </div>
      <div
        dir="ltr"
        className={cn(
          'grid gap-content-gap-xs',
          options.length === 2 ? 'grid-cols-2' : 'grid-cols-3',
        )}
      >
        {options.map((operation) => {
          const label = operationLatex(operation, letter)
          const rewriteKey = REWRITE_LABEL_KEYS[operation.kind]
          return (
            <button
              key={label ?? operation.kind}
              type="button"
              onClick={() => onChoose(operation)}
              className="min-h-14 rounded-xl border border-border bg-background text-heading-xl font-normal text-foreground hover:border-success/50 hover:bg-success/5 active:scale-[.98] transition-all duration-normal"
            >
              {label !== null ? (
                <MathMarkdown content={`$${label}$`} />
              ) : (
                <span className="text-body-sm font-semibold">
                  {rewriteKey ? t(rewriteKey) : operation.kind}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
