// @vitest-environment jsdom
import React, { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { AlgebraQuestion } from '@/ui/shared/exerciserenderer/questions/AlgebraQuestion'
import { isAlgebraSolved } from '@/ui/shared/exerciserenderer/utils/answerChecking'
import type { UserAnswer } from '@/ui/shared/exerciserenderer/types'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import { NOTE_KEYS } from '@/ui/shared/exerciserenderer/questions/AlgebraQuestion/algebraLabels'
import { generateAlgebraOptions } from '@/infra/math/algebra/algebra_options'
import { algebraExpressionOf } from '@/infra/math/algebra/algebra_analysis'
import { replayAlgebra } from '@/infra/math/algebra/algebra_solver'

const block = { ...ExerciseBlockDefaults.question_algebra(), id: 'q1' }
const t = (key: string) => key
let latest: UserAnswer = { type: 'algebra', steps: [] }

function Harness() {
  const [answer, setAnswer] = useState<UserAnswer>({ type: 'algebra', steps: [] })
  const onChange = (next: UserAnswer) => {
    latest = next
    setAnswer(next)
  }
  return <AlgebraQuestion question={block} answer={answer} onChange={onChange} t={t} />
}

/** The options on screen, in order, for the line the student is on. */
function currentOptions() {
  const start = algebraExpressionOf(block)
  if (!start) throw new Error('default block should parse')
  const steps = latest.type === 'algebra' ? latest.steps : []
  const played = replayAlgebra(start, block.technique, steps)
  const line = played.at(-1)?.result ?? start
  return generateAlgebraOptions(line, block.technique, `q1:0:${played.length}`)
}

const optionButtons = () =>
  screen.getAllByRole('button').filter((b) => !b.textContent?.includes('algebraReset'))

afterEach(cleanup)

describe('AlgebraQuestion', { timeout: 20_000 }, () => {
  it('notes a mistake, then walks correct lines to the final form', () => {
    render(<Harness />)

    const options = currentOptions()
    const wrongIndex = options.findIndex((o) => !o.correct)
    const wrong = options[wrongIndex]
    if (wrong.correct) throw new Error('expected a wrong option')
    fireEvent.click(optionButtons()[wrongIndex])
    expect(screen.getByRole('status').textContent).toContain(NOTE_KEYS[wrong.reason])
    expect(optionButtons()[wrongIndex]).toHaveProperty('disabled', true)
    expect(latest).toEqual({ type: 'algebra', steps: [] })

    for (let step = 0; step < 5 && !screen.queryByText('algebraSolved'); step++) {
      const index = currentOptions().findIndex((o) => o.correct)
      fireEvent.click(optionButtons()[index])
    }

    expect(screen.getByText('algebraSolved')).toBeTruthy()
    expect(screen.getAllByText(/algebraMove/).length).toBe(3)
    expect(isAlgebraSolved(block, latest)).toBe(true)
  })
})
