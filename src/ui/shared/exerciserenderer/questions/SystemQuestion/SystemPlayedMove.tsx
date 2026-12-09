import React from 'react'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import { moveLine } from '@/infra/math/system/system_moves'
import { pairLatex } from '@/infra/math/system/system_source'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { AlgebraLine } from '../AlgebraQuestion/AlgebraLine'
import { EquationPlayedStep } from '../EquationQuestion/EquationPlayedStep'
import { NotebookRow } from '../EquationQuestion/NotebookRow'
import type { PlayedSystemMove } from './replaySystemMoves'
import { systemCaption } from './systemLabels'

const math = (latex: string) => <MathMarkdown content={`$${latex}$`} />

/**
 * One played move in the notebook: a step of the one-unknown equation as in
 * the equation block, or a caption in red and the line the move wrote (the
 * whole pair again after isolating or multiplying).
 */
export function SystemPlayedMove({
  played,
  t,
}: {
  played: PlayedSystemMove
  t: (key: string) => string
}) {
  const { move, before, after, helpful } = played
  if (move.kind === 'step') {
    return after.single ? (
      <EquationPlayedStep
        operation={move.op}
        after={after.single.state}
        helpful={helpful}
        letter={after.single.letter}
        t={t}
      />
    ) : null
  }
  const caption = (
    <div className="mt-2 text-center text-body-sm font-semibold text-destructive">
      <MathMarkdown content={systemCaption(move, before, t)} />
    </div>
  )
  if (move.kind === 'isolate' || move.kind === 'scale') {
    return (
      <>
        {caption}
        <AlgebraLine latex={pairLatex(after.pair)} />
      </>
    )
  }
  const line = moveLine(before, move)
  if (!line) return null
  const { left, right } = equationLatex(line)
  return (
    <>
      {caption}
      <NotebookRow left={math(left)} right={math(right)} />
    </>
  )
}
