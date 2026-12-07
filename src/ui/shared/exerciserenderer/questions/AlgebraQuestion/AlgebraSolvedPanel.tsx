import React from 'react'
import { algebraCheck } from '@/infra/math/algebra/algebra_analysis'
import { fractionLatex, fractionsEqual } from '@/infra/math/equation/equation_fraction'
import type { Expr } from '@/infra/math/equation/equation_types'
import { AlgebraLine } from './AlgebraLine'

interface AlgebraSolvedPanelProps {
  start: Expr
  result: Expr
  /** The order of operations has no x to check with. */
  withCheck: boolean
  t: (key: string) => string
}

/** Finished message plus both ends evaluated at the same x. */
export function AlgebraSolvedPanel({ start, result, withCheck, t }: AlgebraSolvedPanelProps) {
  const check = withCheck ? algebraCheck(start, result) : null
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <p role="status" className="text-center text-body-md font-bold text-success">
        {t('algebraSolved')}
      </p>
      {check && (
        <>
          <p className="text-body-sm font-semibold text-foreground">{t('algebraCheckTitle')}</p>
          <div className="flex flex-col gap-1 rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm">
            <AlgebraLine latex={`${check.start.latex} = ${fractionLatex(check.start.value)}`} />
            <AlgebraLine
              latex={`${check.result.latex} = ${fractionLatex(check.result.value)}`}
              className="text-success font-bold"
            />
          </div>
          {fractionsEqual(check.start.value, check.result.value) && (
            <p className="text-center text-body-sm font-bold text-success">
              {t('algebraCheckHolds')}
            </p>
          )}
        </>
      )}
    </div>
  )
}
