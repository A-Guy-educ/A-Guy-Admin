import React from 'react'
import { substitutionCheck } from '@/infra/math/equation/equation_analysis'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import type { Fraction } from '@/infra/math/equation/equation_fraction'
import type { Equation } from '@/infra/math/equation/equation_types'
import { EquationLine } from './EquationLine'

interface EquationSolvedPanelProps {
  start: Equation
  solutions: Fraction[]
  t: (key: string) => string
}

/** Solved message plus substituting each x back into the equation as it was typed. */
export function EquationSolvedPanel({ start, solutions, t }: EquationSolvedPanelProps) {
  const original = equationLatex(start)
  const checks = solutions.flatMap((x) => {
    const check = substitutionCheck(start, x)
    return check ? [check] : []
  })
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <p role="status" className="text-center text-body-md font-bold text-success">
        {t('equationSolved')}
      </p>
      {checks.length > 0 && (
        <p className="text-body-sm font-semibold text-foreground">{t('equationCheckTitle')}</p>
      )}
      {checks.map((check, index) => (
        <div
          key={index}
          className="flex flex-col gap-1 rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
        >
          <EquationLine left={original.left} right={original.right} />
          <EquationLine left={check.substituted.left} right={check.substituted.right} />
          <EquationLine
            left={check.evaluated.left}
            right={check.evaluated.right}
            className="text-success font-bold"
          />
        </div>
      ))}
      {checks.length > 0 && checks.every((check) => check.holds) && (
        <p className="text-center text-body-sm font-bold text-success">{t('equationCheckHolds')}</p>
      )}
    </div>
  )
}
