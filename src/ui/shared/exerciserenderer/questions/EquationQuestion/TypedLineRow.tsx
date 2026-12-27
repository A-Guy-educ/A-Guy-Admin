import React from 'react'
import { cn } from '@/infra/utils/ui'
import type { EquationOperation, Letter } from '@/infra/math/equation/equation_types'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { MoveCell, NotebookRow } from './NotebookRow'

export interface LineDraft {
  left: string
  right: string
  move: string
}

interface TypedLineRowProps {
  /** 2 types the right side, 3 both sides, 4 the move too. */
  level: 2 | 3 | 4
  draft: LineDraft
  onDraft: (change: Partial<LineDraft>) => void
  /** Level 2: the left side, already worked out, as LaTeX. */
  givenLeft?: string
  /** The move being written out; at level 4 with none, the student types it. */
  operation: EquationOperation | null
  onSubmit: () => void
  /** The unknown's letter, y in the second part of a system. */
  letter?: Letter
  t: (key: string) => string
}

const FIELD =
  'h-10 w-full min-w-0 rounded-lg border bg-background px-1 text-center text-body-lg text-foreground focus:outline-none focus:ring-2 focus:ring-primary/30'

/** The line the student writes, in the notebook's own columns. */
export function TypedLineRow(props: TypedLineRowProps) {
  const { level, draft, onDraft, givenLeft, operation, onSubmit, letter = 'x', t } = props
  const field = (key: keyof LineDraft, label: string, className = 'border-border') => (
    <input
      type="text"
      dir="ltr"
      value={draft[key]}
      onChange={(e) => onDraft({ [key]: e.target.value })}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          onSubmit()
        }
      }}
      aria-label={t(label)}
      placeholder={key === 'move' ? `−${letter}` : '?'}
      autoComplete="off"
      spellCheck={false}
      className={cn(FIELD, className)}
    />
  )
  const left =
    level === 2 && givenLeft !== undefined ? (
      <MathMarkdown content={`$${givenLeft}$`} />
    ) : (
      field('left', 'equationLeftSide')
    )
  const move = operation ? (
    <MoveCell operation={operation} letter={letter} t={t} />
  ) : (
    field('move', 'equationMoveField', 'border-destructive/30 font-semibold text-destructive')
  )
  return <NotebookRow left={left} right={field('right', 'equationRightSide')} move={move} />
}
