// @vitest-environment jsdom
import React, { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { generateOptions } from '@/infra/math/equation/equation_options'
import { isHelpful } from '@/infra/math/equation/equation_solver'
import { replaySystem, startSystem, systemStage } from '@/infra/math/system/system_moves'
import { generateSystemOptions } from '@/infra/math/system/system_options'
import { activeEquation } from '@/infra/math/system/system_solver'
import { systemPairOf } from '@/infra/math/system/system_source'
import type { SystemMethod, SystemState } from '@/infra/math/system/system_types'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import { QuestionEquationBlockSchema } from '@/server/payload/collections/Exercises/schemas'
import { EquationQuestion } from '@/ui/shared/exerciserenderer/questions/EquationQuestion'
import {
  checkQuestionAnswer,
  getInitialAnswer,
  readSystemAnswer,
  type AnswerErrorMessages,
} from '@/ui/shared/exerciserenderer/utils/answerChecking'
import type { QuestionEquationBlock, UserAnswer } from '@/ui/shared/exerciserenderer/types'

const t = (key: string) => key
const messages = new Proxy({} as AnswerErrorMessages, { get: (_, key) => String(key) })
let latest: UserAnswer = { type: 'system', method: null, moves: [] }

const systemBlock = (settings: Partial<QuestionEquationBlock> = {}): QuestionEquationBlock => ({
  ...ExerciseBlockDefaults.question_equation_system(),
  id: 'q1',
  autoLevel: false,
  ...settings,
})

function Harness({ block }: { block: QuestionEquationBlock }) {
  const [answer, setAnswer] = useState<UserAnswer>(getInitialAnswer(block))
  const onChange = (next: UserAnswer) => {
    latest = next
    setAnswer(next)
  }
  return <EquationQuestion question={block} answer={answer} onChange={onChange} t={t} />
}

const play = (block: QuestionEquationBlock) => {
  latest = getInitialAnswer(block)
  render(<Harness block={block} />)
}

const moves = () => readSystemAnswer(latest).moves

function currentState(block: QuestionEquationBlock): SystemState {
  const start = startSystem(systemPairOf(block)!)
  return replaySystem(start, moves()).at(-1) ?? start
}

const NOT_OPTIONS =
  /equationLevel|equationHint|equationUndo|equationReset|equationCheckLine|equationChangeMove|algebraCheck|systemMethod/
const optionButtons = () =>
  screen.getAllByRole('button').filter((b) => !NOT_OPTIONS.test(b.textContent ?? ''))

/** Click a right (or wrong) option for where the solution stands, as the view generated them. */
function choose(block: QuestionEquationBlock, method: SystemMethod, right = true) {
  const state = currentState(block)
  const seed = `q1:0:${moves().length}`
  if (systemStage(state) === 'single') {
    const active = activeEquation(state)!
    const options = generateOptions(active, seed, 3)
    fireEvent.click(optionButtons()[options.findIndex((op) => isHelpful(active, op) === right)])
    return
  }
  const options = generateSystemOptions(state, method, seed, 3)
  fireEvent.click(optionButtons()[options.findIndex((option) => option.correct === right)])
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

afterEach(cleanup)

describe('system of equations', { timeout: 30_000 }, () => {
  it('asks for the method, then solves line by line to the check', async () => {
    const block = systemBlock()
    play(block)
    fireEvent.click(screen.getByText('systemMethodSubstitution'))
    expect(readSystemAnswer(latest).method).toBe('substitution')

    choose(block, 'substitution', false)
    expect(screen.getByText(/^systemNote/)).toBeTruthy()
    expect(moves()).toHaveLength(0)
    expect(optionButtons().some((b) => (b as HTMLButtonElement).disabled)).toBe(true)

    for (let i = 0; i < 12 && !screen.queryByText('systemSolved'); i++) {
      choose(block, 'substitution')
    }
    expect(screen.getByText('systemSolved')).toBeTruthy()
    expect(screen.getByText('systemCheckHolds')).toBeTruthy()
    expect(moves().map((m) => m.kind)).toContain('back')
    expect((await checkQuestionAnswer(block, latest, messages)).isCorrect).toBe(true)
  })

  it('writes the one-unknown lines in y after eliminating x', () => {
    const block = systemBlock({
      source: '2x + 3y = 12',
      secondSource: '4x - y = 10',
      systemMethod: 'elimination',
    })
    play(block)
    expect(screen.queryByText('systemMethodSubstitution')).toBeNull()
    for (let i = 0; i < 6 && currentState(block).found.y === undefined; i++) {
      choose(block, 'elimination')
    }
    expect(currentState(block).found).toEqual({ y: { n: 2, d: 1 } })
    // KaTeX keeps each side's LaTeX: the solved line reads y = 2, not x = 2.
    const sides = [...document.querySelectorAll('annotation')].map((a) => a.textContent)
    expect(sides).toContain('y')
    expect(sides).not.toContain('x')
  })

  it('at level 2 fills the blank, at level 3 writes the line', () => {
    const block = systemBlock({ systemMethod: 'substitution', startLevel: 2 })
    play(block)
    type('algebraBlankField', '2x + 7')
    fireEvent.click(screen.getByText('algebraCheck'))
    expect(screen.getByText('algebraBlankWrong')).toBeTruthy()
    type('algebraBlankField', '7 - 2x')
    fireEvent.click(screen.getByText('algebraCheck'))
    expect(moves()).toEqual([{ kind: 'isolate', index: 0, letter: 'y' }])

    cleanup()
    play(systemBlock({ systemMethod: 'substitution', startLevel: 3 }))
    type('algebraLineField', 'y = 2x + 7')
    fireEvent.click(screen.getByText('algebraCheck'))
    expect(screen.getByText('algebraLineWrong')).toBeTruthy()
    type('algebraLineField', 'x = y + 2')
    fireEvent.click(screen.getByText('algebraCheck'))
    expect(moves()).toEqual([{ kind: 'isolate', index: 1, letter: 'x' }])
  })

  it('reads saved answers safely and checks them', async () => {
    const block = systemBlock({ systemMethod: 'substitution' })
    const answer = (raw: unknown[]): UserAnswer =>
      ({ type: 'system', method: null, moves: raw }) as UserAnswer
    expect((await checkQuestionAnswer(block, answer([]), messages)).message).toBe('selectAnAnswer')
    const partial = answer([{ kind: 'isolate', index: 0, letter: 'y' }, { kind: 'bogus' }])
    expect(readSystemAnswer(partial).moves).toHaveLength(1)
    expect((await checkQuestionAnswer(block, partial, messages)).isCorrect).toBe(false)
  })
})

describe('system block schema', () => {
  const issues = (block: QuestionEquationBlock) =>
    QuestionEquationBlockSchema.safeParse(block).error?.issues.map((i) => i.message) ?? []

  it('accepts a solvable system and explains the rest', () => {
    expect(issues(systemBlock())).toEqual([])
    expect(issues(systemBlock({ secondSource: '2x + y = 3' }))).toEqual([
      'The lines are parallel: there is no solution',
    ])
    expect(issues(systemBlock({ secondSource: undefined }))).toEqual(['Type both equations'])
  })
})
