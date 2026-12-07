// @vitest-environment jsdom
import React, { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { FillBlanksQuestion } from '@/ui/shared/exerciserenderer/questions/FillBlanksQuestion'
import {
  checkQuestionAnswer,
  getInitialAnswer,
  type AnswerErrorMessages,
} from '@/ui/shared/exerciserenderer/utils/answerChecking'
import type {
  CheckResult,
  FillBlank,
  QuestionFreeResponseBlock,
  UserAnswer,
} from '@/ui/shared/exerciserenderer/types'

const t = (key: string) => (key === 'blankLabel' ? 'Blank {n}' : key)
const messages = new Proxy({} as AnswerErrorMessages, { get: (_, key) => String(key) })
let latest: UserAnswer = { type: 'blanks', values: [] }

const fillIn = (prompt: string, blanks: FillBlank[]): QuestionFreeResponseBlock => ({
  id: 'q1',
  type: 'question_free_response',
  prompt: { type: 'rich_text', format: 'md-math-v1', value: prompt },
  answer: { acceptedAnswers: blanks.map((b) => b.acceptedAnswers[0]), blanks },
})

function Harness({ block }: { block: QuestionFreeResponseBlock }) {
  const [answer, setAnswer] = useState<UserAnswer>(getInitialAnswer(block))
  const [result, setResult] = useState<CheckResult | null>(null)
  const onChange = (next: UserAnswer) => {
    latest = next
    setAnswer(next)
    setResult(null)
  }
  const check = async () => setResult(await checkQuestionAnswer(block, answer, messages))
  return (
    <>
      <FillBlanksQuestion
        question={block}
        answer={answer}
        onChange={onChange}
        disabled={false}
        checkResult={result}
        t={t}
      />
      <button onClick={check}>check</button>
      {result && <output>{result.isCorrect ? 'right' : (result.message ?? 'wrong')}</output>}
    </>
  )
}

const show = (block: QuestionFreeResponseBlock) => {
  latest = getInitialAnswer(block)
  render(<Harness block={block} />)
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

afterEach(cleanup)

describe('fill-in question', () => {
  it('puts a box in the sentence and keeps it while the student types', () => {
    show(fillIn('Dani has ___ apples', [{ acceptedAnswers: ['4'] }]))
    const box = screen.getByLabelText('Blank 1')
    expect(box.closest('p')?.textContent).toBe('Dani has  apples')
    type('Blank 1', '4')
    expect(latest).toEqual({ type: 'blanks', values: ['4'] })
    expect(screen.getByLabelText('Blank 1')).toBe(box)
  })

  it('puts a box between the two halves of a formula', () => {
    show(fillIn('$5 + ___ = 12$', [{ acceptedAnswers: ['7'] }]))
    const paragraph = screen.getByLabelText('Blank 1').closest('p')
    expect(paragraph?.querySelectorAll('.katex')).toHaveLength(2)
  })

  it('offers a list for a choice blank', () => {
    show(fillIn('A ___ number', [{ acceptedAnswers: ['big'], choices: ['big', 'small'] }]))
    expect(screen.getByRole('combobox', { name: 'Blank 1' }).textContent).toContain('blankChoose')
  })

  it('marks each blank after a check', async () => {
    show(fillIn('___ and ___', [{ acceptedAnswers: ['4'] }, { acceptedAnswers: ['1/2'] }]))
    fireEvent.click(screen.getByText('check'))
    expect(await screen.findByText('enterAnAnswer')).toBeTruthy()

    type('Blank 1', '4')
    type('Blank 2', '0.4')
    fireEvent.click(screen.getByText('check'))
    expect(await screen.findByText('1/2')).toBeTruthy()
    expect(screen.getByLabelText('Blank 1').className).toContain('border-success')
    expect(screen.getByLabelText('Blank 2').className).toContain('border-destructive')

    type('Blank 2', '0.5')
    expect(screen.getByLabelText('Blank 2').className).not.toContain('border-destructive')
    fireEvent.click(screen.getByText('check'))
    expect(await screen.findByText('right')).toBeTruthy()
  })
})
