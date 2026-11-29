import React from 'react'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { operationLatex } from '@/infra/math/equation/equation_latex'
import type { EquationOperation } from '@/infra/math/equation/equation_types'
import { REWRITE_LABEL_KEYS } from './EquationPlayedStep'

interface EquationOptionButtonsProps {
  options: EquationOperation[]
  onChoose: (operation: EquationOperation) => void
  t: (key: string) => string
}

/** The option row: math labels for both-sides moves, text for rewrites. */
export function EquationOptionButtons({ options, onChoose, t }: EquationOptionButtonsProps) {
  return (
    <>
      <p className="text-center text-body-md font-semibold text-foreground">
        {t('equationPrompt')}
      </p>
      <div dir="ltr" className="grid grid-cols-3 gap-content-gap-xs.5">
        {options.map((operation) => {
          const label = operationLatex(operation)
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
    </>
  )
}
