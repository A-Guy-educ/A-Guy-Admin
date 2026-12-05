import React from 'react'
import { cn } from '@/infra/utils/ui'
import type { EquationOperation, EquationState } from '@/infra/math/equation/equation_types'
import { MoveCell, NotebookRule, StateRow } from './NotebookRow'

interface EquationPlayedStepProps {
  operation: EquationOperation
  after: EquationState
  helpful: boolean
  t: (key: string) => string
}

/**
 * One notebook step: a rule, then the line with the move that led to it on
 * the right — green when the move helped.
 */
export function EquationPlayedStep({ operation, after, helpful, t }: EquationPlayedStepProps) {
  return (
    <>
      <NotebookRule />
      <StateRow
        state={after}
        move={<MoveCell operation={operation} t={t} />}
        className={cn(helpful && 'rounded-lg bg-success/10 text-success font-semibold')}
        t={t}
      />
    </>
  )
}
