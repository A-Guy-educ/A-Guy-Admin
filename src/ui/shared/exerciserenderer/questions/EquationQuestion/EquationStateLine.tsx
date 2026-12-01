import React from 'react'
import { cn } from '@/infra/utils/ui'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import type { EquationState } from '@/infra/math/equation/equation_types'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { EquationLine } from './EquationLine'

interface EquationStateLineProps {
  state: EquationState
  t: (key: string) => string
  className?: string
}

/** One notebook row: an equation, or alternatives joined by "or" (x = 2 or x = −2). */
export function EquationStateLine({ state, t, className }: EquationStateLineProps) {
  if (state.length === 1) {
    const { left, right } = equationLatex(state[0])
    return <EquationLine left={left} right={right} className={className} />
  }
  return (
    <div
      dir="ltr"
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-content-gap-sm gap-y-1 max-w-md mx-auto text-heading-lg font-normal',
        className,
      )}
    >
      {state.map((eq, index) => {
        const { left, right } = equationLatex(eq)
        return (
          <React.Fragment key={index}>
            {index > 0 && (
              <span className="text-body-md font-semibold text-muted-foreground">
                {t('equationOr')}
              </span>
            )}
            <MathMarkdown content={`$${left} = ${right}$`} />
          </React.Fragment>
        )
      })}
    </div>
  )
}
