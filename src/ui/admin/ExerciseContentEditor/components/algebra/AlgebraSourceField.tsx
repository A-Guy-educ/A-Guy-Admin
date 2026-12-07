'use client'

import React, { useMemo } from 'react'
import { analyzeAlgebra } from '@/infra/math/algebra/algebra_analysis'
import type { AlgebraTechnique } from '@/infra/math/algebra/algebra_types'
import { lineLatex } from '@/infra/math/algebra/algebra_print'
import { MathField } from '@/ui/shared/primitives/MathInput/MathField'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'

interface AlgebraSourceFieldProps {
  value: string
  technique: AlgebraTechnique
  onChange: (value: string) => void
}

/**
 * The starting expression (typing `/` makes a fraction), with live feedback:
 * the final form and the shortest number of steps, or why the technique
 * cannot take it yet.
 */
export const AlgebraSourceField: React.FC<AlgebraSourceFieldProps> = ({
  value,
  technique,
  onChange,
}) => {
  const analysis = useMemo(() => analyzeAlgebra(value, technique), [value, technique])
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <div dir="ltr">
        <MathField
          value={value}
          onChange={onChange}
          placeholder="3(x - 2) + 2(x + 1)"
          className="rounded-md border border-border bg-background px-2 py-1"
        />
      </div>
      {analysis.ok ? (
        <div dir="ltr" className="flex items-center gap-content-gap-xs text-body-sm text-success">
          <span>→</span>
          <MathMarkdown content={`$${lineLatex(analysis.result, technique)}$`} />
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
