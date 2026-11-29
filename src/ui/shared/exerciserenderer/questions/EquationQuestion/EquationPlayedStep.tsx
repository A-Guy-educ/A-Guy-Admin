import React from 'react'
import { cn } from '@/infra/utils/ui'
import { equationLatex, operationLatex } from '@/infra/math/equation/equation_latex'
import type { Equation, EquationOperation } from '@/infra/math/equation/equation_types'
import { EquationLine } from './EquationLine'

interface EquationPlayedStepProps {
  operation: EquationOperation
  after: Equation
  helpful: boolean
  t: (key: string) => string
}

/** Text labels for rewrite steps, which change one side's form, not both sides. */
export const REWRITE_LABEL_KEYS: Partial<Record<EquationOperation['kind'], string>> = {
  collect: 'equationOpCollect',
}

/**
 * One notebook step: the operation (in red on both sides, or a caption for a
 * rewrite), a rule, then the resulting line — green when the move helped.
 */
export function EquationPlayedStep({ operation, after, helpful, t }: EquationPlayedStepProps) {
  const label = operationLatex(operation)
  const line = equationLatex(after)
  const rewriteKey = REWRITE_LABEL_KEYS[operation.kind]
  return (
    <>
      {label !== null ? (
        <EquationLine left={label} right={label} className="mt-1 text-destructive font-semibold" />
      ) : (
        <p className="mt-1 text-center text-body-sm font-semibold text-destructive">
          {rewriteKey ? t(rewriteKey) : operation.kind}
        </p>
      )}
      <div className="max-w-sm mx-auto border-b border-border mt-1 mb-2" />
      <EquationLine
        left={line.left}
        right={line.right}
        className={cn(helpful && 'rounded-lg bg-success/10 text-success font-semibold')}
      />
    </>
  )
}
