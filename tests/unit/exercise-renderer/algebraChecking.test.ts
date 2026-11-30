import { describe, it, expect } from 'vitest'
import {
  checkQuestionAnswer,
  getInitialAnswer,
  isAutoGradedAnswer,
} from '@/ui/shared/exerciserenderer/utils/answerChecking'
import type { UserAnswer } from '@/ui/shared/exerciserenderer/types'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import { ContentBlockSchema } from '@/server/payload/collections/Exercises/schemas'
import type { QuestionAlgebraBlock } from '@/server/payload/collections/Exercises/types'

const MESSAGES = {
  invalidAnswerType: 'Invalid answer type',
  selectTrueFalse: 'Select true/false',
  noCorrectAnswer: 'No correct answer',
  selectAnAnswer: 'Select an answer',
  enterAnAnswer: 'Enter an answer',
  unknownVariant: 'Unknown variant',
  validationFailed: 'Validation failed',
  validationError: 'Validation error',
  connectionError: 'Connection error',
}

// Default block: 3(x − 2) + 2(x + 1), opening brackets.
const block: QuestionAlgebraBlock = ExerciseBlockDefaults.question_algebra()
const SOLVED = ['3x - 6 + 2\\left(x + 1\\right)', '3x - 6 + 2x + 2', '5x - 4']
const answer = (steps: unknown): UserAnswer => ({ type: 'algebra', steps }) as UserAnswer

describe('algebra answer checking', () => {
  it('starts with no lines', () => {
    expect(getInitialAnswer(block)).toEqual({ type: 'algebra', steps: [] })
  })

  it('is correct once the last line is the final form', async () => {
    const solved = await checkQuestionAnswer(block, answer(SOLVED), MESSAGES)
    const partial = await checkQuestionAnswer(block, answer(SOLVED.slice(0, 2)), MESSAGES)
    expect(solved.isCorrect).toBe(true)
    expect(partial.isCorrect).toBe(false)
    expect(isAutoGradedAnswer(block, answer(SOLVED))).toBe(true)
    expect(isAutoGradedAnswer(block, answer(SOLVED.slice(0, 2)))).toBe(false)
  })

  it('rejects lines that are not correct moves, and malformed saved answers', async () => {
    const skipped = await checkQuestionAnswer(block, answer(['5x - 4']), MESSAGES)
    expect(skipped.isCorrect).toBe(false)
    expect(isAutoGradedAnswer(block, answer('5x - 4'))).toBe(false)
    expect(isAutoGradedAnswer(block, answer([1, 2, 3]))).toBe(false)
    const empty = await checkQuestionAnswer(block, answer([]), MESSAGES)
    expect(empty).toEqual({ isCorrect: false, message: MESSAGES.selectAnAnswer })
  })
})

describe('algebra block schema', () => {
  it('accepts the default block', () => {
    expect(ContentBlockSchema.safeParse(block).success).toBe(true)
  })

  it('rejects an expression the technique cannot practice', () => {
    const result = ContentBlockSchema.safeParse({ ...block, technique: 'reduce' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({
      path: ['source'],
      message: expect.stringMatching(/Type a fraction/),
    })
  })
})
