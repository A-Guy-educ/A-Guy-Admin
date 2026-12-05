// @vitest-environment jsdom
import React, { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { EquationQuestion } from '@/ui/shared/exerciserenderer/questions/EquationQuestion'
import { checkQuestionAnswer } from '@/ui/shared/exerciserenderer/utils/answerChecking'
import type { QuestionEquationBlock, UserAnswer } from '@/ui/shared/exerciserenderer/types'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import type { IndependenceLevel } from '@/infra/math/equation/equation_independence'
import { equationLatex } from '@/infra/math/equation/equation_latex'
import { generateOptions } from '@/infra/math/equation/equation_options'
import { activeIndex, applyMoves, isHelpful } from '@/infra/math/equation/equation_solver'
import { dynamicEquationOf } from '@/infra/math/equation/equation_source'
import { applyMove } from '@/infra/math/equation/equation_split'
import type { Equation, EquationOperation } from '@/infra/math/equation/equation_types'

const t = (key: string) => key
let latest: UserAnswer = { type: 'equation', completedSteps: 0 }

const dynamicBlock = (source: string, settings: Partial<QuestionEquationBlock> = {}) => ({
  ...ExerciseBlockDefaults.question_equation(),
  id: 'q1',
  mode: 'dynamic' as const,
  source,
  ...settings,
})

function Harness({ block }: { block: QuestionEquationBlock }) {
  const [answer, setAnswer] = useState<UserAnswer>({ type: 'equation', completedSteps: 0 })
  const onChange = (next: UserAnswer) => {
    latest = next
    setAnswer(next)
  }
  return <EquationQuestion question={block} answer={answer} onChange={onChange} t={t} />
}

const play = (block: QuestionEquationBlock) => {
  latest = { type: 'equation', completedSteps: 0 }
  render(<Harness block={block} />)
}

const savedMoves = () => (latest.type === 'equation' ? (latest.operations ?? []) : [])

/** The alternative being solved and the options on screen for it. */
function currentStep(block: QuestionEquationBlock) {
  const start = dynamicEquationOf(block)
  const state = start && applyMoves(start, savedMoves())
  if (!state) throw new Error('the block should replay')
  const active = state[activeIndex(state)]
  const seed = `q1:0:${savedMoves().length}`
  return { active, options: generateOptions(active, seed, block.optionCount ?? 3) }
}

const NOT_OPTIONS =
  /equationLevel|equationHint|equationUndo|equationReset|equationCheckLine|equationChangeMove/
const optionButtons = () =>
  screen.getAllByRole('button').filter((b) => !NOT_OPTIONS.test(b.textContent ?? ''))

function choose(block: QuestionEquationBlock, helpful: boolean): EquationOperation {
  const { active, options } = currentStep(block)
  const index = options.findIndex((op) => isHelpful(active, op) === helpful)
  fireEvent.click(optionButtons()[index])
  return options[index]
}

const lineAfter = (active: Equation, op: EquationOperation) =>
  equationLatex((applyMove(active, op) ?? [active])[0])

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

const activeLevel = () =>
  screen.getAllByRole('button').find((b) => b.getAttribute('aria-pressed') === 'true')?.textContent

afterEach(cleanup)

describe('dynamic equation', { timeout: 20_000 }, () => {
  it('splits a quadratic into alternatives and checks every solution', async () => {
    const block = dynamicBlock('x^2 - 5x + 6 = 0', { autoLevel: false })
    play(block)
    let sawSplit = false
    for (let step = 0; step < 8 && !screen.queryByText('equationSolved'); step++) {
      choose(block, true)
      sawSplit ||= screen.queryAllByText('equationOr').length > 0
    }
    expect(screen.getByText('equationSolved')).toBeTruthy()
    expect(sawSplit).toBe(true)
    const result = await checkQuestionAnswer(block, latest, {
      invalidAnswerType: '',
      selectTrueFalse: '',
      noCorrectAnswer: '',
      selectAnAnswer: '',
      enterAnAnswer: '',
      unknownVariant: '',
      validationFailed: '',
      validationError: '',
      connectionError: '',
    })
    expect(result.isCorrect).toBe(true)
  })

  it('moves up a level after two clean steps', () => {
    const block = dynamicBlock('\\frac{x}{2} + \\frac{x + 1}{3} = 4')
    play(block)
    expect(activeLevel()).toBe('1equationLevel1')
    choose(block, true)
    choose(block, true)
    expect(screen.getByText('equationLevelUp')).toBeTruthy()
    expect(activeLevel()).toBe('2equationLevel2')
  })

  it('at level 3, checks both typed sides by value', () => {
    const block = dynamicBlock('2x + 3 = x + 8', { startLevel: 3, autoLevel: false })
    play(block)
    const { active } = currentStep(block)
    const op = choose(block, true)
    expect(savedMoves()).toHaveLength(0)
    type('equationLeftSide', '2x')
    type('equationRightSide', 'x')
    fireEvent.click(screen.getByText('equationCheckLine'))
    expect(screen.getByText(/equationTyped/)).toBeTruthy()
    const { left, right } = lineAfter(active, op)
    type('equationLeftSide', left)
    type('equationRightSide', right)
    fireEvent.click(screen.getByText('equationCheckLine'))
    expect(savedMoves()).toEqual([op])
  })

  it('at level 4, takes the move as typed', () => {
    const block = dynamicBlock('2x + 3 = x + 8', { startLevel: 4, autoLevel: false })
    play(block)
    expect(optionButtons().filter((b) => b.closest('[dir="ltr"]'))).toHaveLength(0)
    type('equationMoveField', 'x')
    fireEvent.click(screen.getByText('equationCheckLine'))
    expect(screen.getByText('equationMoveUnreadable')).toBeTruthy()
    type('equationMoveField', '-x')
    type('equationLeftSide', 'x + 3')
    type('equationRightSide', '8')
    fireEvent.click(screen.getByText('equationCheckLine'))
    expect(savedMoves()).toEqual([{ kind: 'add_x', value: { n: -1, d: 1 } }])
  })

  it('moves down a level after three steps with hints', () => {
    const block = dynamicBlock('\\frac{x}{2} + \\frac{x + 1}{3} = 4', { startLevel: 2 })
    play(block)
    for (let step = 0; step < 3; step++) {
      fireEvent.click(screen.getByText('equationHint'))
      const { active } = currentStep(block)
      const op = choose(block, false)
      type('equationRightSide', lineAfter(active, op).right)
      fireEvent.click(screen.getByText('equationCheckLine'))
    }
    expect(savedMoves()).toHaveLength(3)
    expect(screen.getByText('equationLevelDown')).toBeTruthy()
    expect(activeLevel()).toBe('1equationLevel1')
  })

  it('starts from a saved level and reports changes', () => {
    const block = dynamicBlock('2x + 3 = x + 8')
    const changes: IndependenceLevel[] = []
    render(
      <EquationQuestion
        question={block}
        answer={{ type: 'equation', completedSteps: 0 }}
        onChange={() => {}}
        t={t}
        independenceLevel={3}
        onIndependenceLevelChange={(level) => changes.push(level)}
      />,
    )
    expect(activeLevel()).toBe('3equationLevel3')
    fireEvent.click(screen.getByText('equationLevel4'))
    expect(changes).toEqual([4])
  })
})
