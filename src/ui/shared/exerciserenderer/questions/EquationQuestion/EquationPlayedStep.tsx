import React from 'react'
import { cn } from '@/infra/utils/ui'
import { operationLatex } from '@/infra/math/equation/equation_latex'
import type { EquationOperation, EquationState } from '@/infra/math/equation/equation_types'
import { EquationLine } from './EquationLine'
import { EquationStateLine } from './EquationStateLine'

interface EquationPlayedStepProps {
  operation: EquationOperation
  after: EquationState
  helpful: boolean
  t: (key: string) => string
}

/** Text labels for rewrite steps, which change one side's form, not both sides. */
export const REWRITE_LABEL_KEYS: Partial<Record<EquationOperation['kind'], string>> = {
  collect: 'equationOpCollect',
  expand: 'equationOpExpand',
  factor: 'equationOpFactor',
  zero_product: 'equationOpZeroProduct',
  sqrt: 'equationOpSqrt',
}

/**
 * One notebook step: the operation (in red on both sides, or a caption for a
 * rewrite or split), a rule, then the resulting line — green when the move
 * helped.
 */
export function EquationPlayedStep({ operation, after, helpful, t }: EquationPlayedStepProps) {
  const label = operationLatex(operation)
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
      <EquationStateLine
        state={after}
        t={t}
        className={cn(helpful && 'rounded-lg bg-success/10 text-success font-semibold')}
      />
    </>
  )
}
