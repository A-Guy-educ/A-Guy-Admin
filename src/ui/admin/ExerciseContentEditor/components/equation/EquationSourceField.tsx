'use client'

import React, { useMemo } from 'react'
import { analyzeEquation } from '@/infra/math/equation/equation_analysis'
import { fractionLatex } from '@/infra/math/equation/equation_fraction'
import { MathField } from '@/ui/shared/primitives/MathInput/MathField'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'

interface EquationSourceFieldProps {
  value: string
  onChange: (value: string) => void
}

/**
 * Free-typed equation for dynamic mode (typing `/` makes a fraction, `sqrt` a
 * root), with live feedback: the solution and the shortest number of steps,
 * or why the solver cannot take it yet.
 */
export const EquationSourceField: React.FC<EquationSourceFieldProps> = ({ value, onChange }) => {
  const analysis = useMemo(() => analyzeEquation(value), [value])
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div dir="ltr">
        <MathField
          value={value}
          onChange={onChange}
          placeholder="2x + 3 = x + 8"
          className="rounded-md border border-border bg-background px-2 py-1"
        />
      </div>
      {analysis.ok ? (
        <div dir="ltr" className="flex items-center gap-content-gap-xs text-body-sm text-success">
          <MathMarkdown
            content={`$${analysis.solutions.map((x) => `x = ${fractionLatex(x)}`).join(' \\;\\text{or}\\; ')}$`}
          />
          <span>
            · shortest path {analysis.steps} step{analysis.steps === 1 ? '' : 's'}
          </span>
        </div>
      ) : (
        <span className="viewport-validation-error">{analysis.error}</span>
      )}
    </div>
  )
}
