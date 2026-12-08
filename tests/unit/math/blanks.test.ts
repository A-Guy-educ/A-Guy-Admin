import { describe, it, expect } from 'vitest'
import { checkBlanks, matchBlank, plainNumber } from '@/infra/math/blanks/blanks_match'
import {
  blankContexts,
  blankMarkdown,
  countBlanks,
  parseBlankPrompt,
  promptWithLines,
} from '@/infra/math/blanks/blanks_prompt'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import { QuestionFreeResponseBlockSchema } from '@/server/payload/collections/Exercises/schemas'
import type {
  FillBlank,
  QuestionFreeResponseBlock,
} from '@/server/payload/collections/Exercises/types'
import {
  asChoices,
  fitBlanks,
  markRight,
  removeChoice,
  setChoice,
  withBlanks,
} from '@/ui/admin/ExerciseContentEditor/components/blanks/fillBlanks'

const slots = (source: string) => blankMarkdown(source, (i) => `[${i}]`)

describe('blanks in a prompt', () => {
  it('numbers every ___ in reading order', () => {
    expect(slots('לדני יש ___ תפוחים ולרון ______.')).toBe('לדני יש [0] תפוחים ולרון [1].')
    expect(countBlanks('No blank here, x_1 and a__b')).toBe(0)
    expect(countBlanks('Escaped \\___ is not a blank')).toBe(0)
  })

  it('splits a formula around its blank', () => {
    expect(slots('Fill in: $5 + ___ = 12$')).toBe('Fill in: $5 +$[0]$= 12$')
    expect(slots('$___ \\times 3 = 12$')).toBe('[0]$\\times 3 = 12$')
    expect(slots('Keep $$x^2$$ and $a$ as they are, ___')).toBe(
      'Keep $$x^2$$ and $a$ as they are, [0]',
    )
    expect(slots('Costs $5 and ___')).toBe('Costs $5 and [0]')
  })

  it('reports blanks a formula cannot be split at', () => {
    expect(parseBlankPrompt('$\\frac{___}{3} = 2$ and $x + ___$').nested).toEqual([0])
  })

  it('shows blanks as numbered lines and with their surroundings', () => {
    expect(promptWithLines('Dani has ___ apples')).toBe('Dani has \\_\\_\\_\\_(1) apples')
    expect(blankContexts('Dani has ___ apples and Ron has ___ pears')).toEqual([
      'Dani has ___ apples and Ron has …',
      '… apples and Ron has ___ pears',
    ])
  })
})

describe('checking a blank', () => {
  const typed = (...acceptedAnswers: string[]): FillBlank => ({ acceptedAnswers })

  it('matches text ignoring case and spacing', () => {
    expect(matchBlank(' Apples ', typed('apples'))).toBe(true)
    expect(matchBlank('תפוחים  ירוקים', typed('תפוחים ירוקים'))).toBe(true)
    expect(matchBlank('pears', typed('apples', 'pears'))).toBe(true)
    expect(matchBlank('', typed('apples'))).toBe(false)
  })

  it('matches numbers by value, and only plain numbers', () => {
    expect(plainNumber('1,000')).toEqual({ n: 1000, d: 1 })
    expect(plainNumber('-0.5')).toEqual({ n: -1, d: 2 })
    expect(matchBlank('0.5', typed('1/2'))).toBe(true)
    expect(matchBlank('\\frac{1}{2}', typed('0.5'))).toBe(true)
    expect(matchBlank('−3', typed('-3'))).toBe(true)
    expect(matchBlank('20%', typed('20'))).toBe(true)
    expect(matchBlank('3+4', typed('7'))).toBe(false)
    expect(matchBlank('3x', typed('3'))).toBe(false)
  })

  it('matches expressions term by term in any order', () => {
    expect(matchBlank('3 + 2x', typed('2x+3'))).toBe(true)
    expect(matchBlank('2(x+1)', typed('2x+2'))).toBe(false)
  })

  it('takes a choice blank only at its right choice', () => {
    const choice: FillBlank = { acceptedAnswers: ['big'], choices: ['big', 'small'] }
    expect(matchBlank('big', choice)).toBe(true)
    expect(matchBlank('small', choice)).toBe(false)
    expect(checkBlanks([typed('4'), choice], ['4'])).toEqual([true, false])
  })
})

describe('the fill-in block', () => {
  const block = (prompt: string, blanks: FillBlank[]): QuestionFreeResponseBlock => ({
    id: 'q1',
    type: 'question_free_response',
    prompt: { type: 'rich_text', format: 'md-math-v1', value: prompt, mediaIds: [] },
    answer: { acceptedAnswers: ['x'], blanks },
  })
  const issues = (b: QuestionFreeResponseBlock) =>
    QuestionFreeResponseBlockSchema.safeParse(b).error?.issues.map((i) => i.message) ?? []

  it('needs one answer per blank and a right choice among the choices', () => {
    expect(issues(ExerciseBlockDefaults.question_fill_blanks())).toEqual([])
    expect(issues(block('Dani has ___ apples', [{ acceptedAnswers: ['4'] }]))).toEqual([])
    expect(issues(block('Dani has ___ apples', []))).not.toEqual([])
    expect(issues(block('___ and ___', [{ acceptedAnswers: ['4'] }]))).toContain(
      'The prompt has 2 blank(s) (___) but 1 answer(s)',
    )
    expect(
      issues(block('It is ___', [{ acceptedAnswers: ['huge'], choices: ['big', 'small'] }])),
    ).toContain('Mark exactly one choice as right')
    expect(issues(block('$\\frac{___}{2}$', [{ acceptedAnswers: ['4'] }]))[0]).toMatch(
      /^Blank 1 is inside/,
    )
  })

  it('keeps blanks in step with the prompt while editing', () => {
    const one = fitBlanks([{ acceptedAnswers: ['4'] }], 2)
    expect(one).toEqual([{ acceptedAnswers: ['4'] }, { acceptedAnswers: [''] }])
    expect(fitBlanks(one, 1)).toEqual([{ acceptedAnswers: ['4'] }])
    const edited = withBlanks(block('___ and ___', []), [
      { acceptedAnswers: ['4', 'four'] },
      { acceptedAnswers: ['big'], choices: ['big', 'small'] },
    ])
    expect(edited.answer.acceptedAnswers).toEqual(['4', 'big'])
  })

  it('keeps the right choice through edits', () => {
    const choice = asChoices({ acceptedAnswers: ['big', ''] })
    expect(choice).toEqual({ acceptedAnswers: ['big'], choices: ['big', ''] })
    const renamed = setChoice(markRight(setChoice(choice, 1, 'small'), 1), 1, 'tiny')
    expect(renamed).toEqual({ acceptedAnswers: ['tiny'], choices: ['big', 'tiny'] })
    const three = { acceptedAnswers: ['c'], choices: ['a', 'b', 'c'] }
    expect(removeChoice(three, 0)).toEqual({ acceptedAnswers: ['c'], choices: ['b', 'c'] })
    expect(removeChoice(three, 2)).toEqual({ acceptedAnswers: ['a'], choices: ['a', 'b'] })
  })
})
