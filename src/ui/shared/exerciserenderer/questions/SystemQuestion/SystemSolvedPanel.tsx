import React from 'react'
import { fractionLatex, type Fraction } from '@/infra/math/equation/equation_fraction'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import type { Letter } from '@/infra/math/equation/equation_types'
import { systemCheck } from '@/infra/math/system/system_analysis'
import type { Pair } from '@/infra/math/system/system_types'
import { AlgebraLine } from '../AlgebraQuestion/AlgebraLine'
import { EquationLine } from '../EquationQuestion/EquationLine'

interface SystemSolvedPanelProps {
  original: Pair
  found: Partial<Record<Letter, Fraction>>
  t: (key: string) => string
}

/** Solved message, x and y, then both put into each equation as it was typed. */
export function SystemSolvedPanel({ original, found, t }: SystemSolvedPanelProps) {
  if (!found.x || !found.y) return null
  const solution = { x: found.x, y: found.y }
  const lines = systemCheck(original, solution)
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <p role="status" className="text-center text-body-md font-bold text-success">
        {t('systemSolved')}
      </p>
      <AlgebraLine
        latex={`x = ${fractionLatex(solution.x)},\\quad y = ${fractionLatex(solution.y)}`}
        className="text-success font-bold"
      />
      {lines && (
        <>
          <p className="text-body-sm font-semibold text-foreground">{t('systemCheckTitle')}</p>
          {lines.map((line, index) => {
            const written = equationLatex(original[index])
            return (
              <div
                key={index}
                className="flex flex-col gap-1 rounded-xl border border-border/40 bg-background/60 dark:bg-card px-2 py-section-sm"
              >
                <EquationLine left={written.left} right={written.right} />
                <EquationLine left={line.substituted.left} right={line.substituted.right} />
                <EquationLine
                  left={line.evaluated.left}
                  right={line.evaluated.right}
                  className="text-success font-bold"
                />
              </div>
            )
          })}
          {lines.every((line) => line.holds) && (
            <p className="text-center text-body-sm font-bold text-success">
              {t('systemCheckHolds')}
            </p>
          )}
        </>
      )}
    </div>
  )
}
