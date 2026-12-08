/**
 * Edits to the blanks of a fill-in question. A typed blank lists the answers
 * it accepts; a choice blank lists its choices and accepts the one marked right.
 */
import type {
  FillBlank,
  QuestionFreeResponseBlock,
} from '@/server/payload/collections/Exercises/types'

export const BLANK_MAX_CHOICES = 4

const EMPTY_BLANK: FillBlank = { acceptedAnswers: [''] }

/** One blank per ___ in the prompt: new ones start empty, extra ones are dropped. */
export const fitBlanks = (blanks: readonly FillBlank[], count: number): FillBlank[] =>
  Array.from({ length: count }, (_, i) => blanks[i] ?? EMPTY_BLANK)

/**
 * The block with these blanks. acceptedAnswers keeps each blank's first answer,
 * in order, for readers that only know open answers.
 */
export function withBlanks(
  block: QuestionFreeResponseBlock,
  blanks: FillBlank[],
): QuestionFreeResponseBlock {
  const firsts = blanks.map((blank) => blank.acceptedAnswers[0]?.trim() ?? '').filter(Boolean)
  return {
    ...block,
    answer: { acceptedAnswers: firsts.length ? firsts : block.answer.acceptedAnswers, blanks },
  }
}

export const replaceAt = <T>(items: readonly T[], index: number, item: T): T[] =>
  items.map((current, i) => (i === index ? item : current))

const without = <T>(items: readonly T[], index: number): T[] => items.filter((_, i) => i !== index)

// Typed blanks -------------------------------------------------------------

export const setAnswer = (blank: FillBlank, index: number, text: string): FillBlank => ({
  acceptedAnswers: replaceAt(blank.acceptedAnswers, index, text),
})

export const addAnswer = (blank: FillBlank): FillBlank => ({
  acceptedAnswers: [...blank.acceptedAnswers, ''],
})

export const removeAnswer = (blank: FillBlank, index: number): FillBlank =>
  blank.acceptedAnswers.length > 1
    ? { acceptedAnswers: without(blank.acceptedAnswers, index) }
    : blank

// Choice blanks ------------------------------------------------------------

/** Which choice is marked right. */
export const rightChoice = (blank: FillBlank) =>
  Math.max(0, blank.choices?.indexOf(blank.acceptedAnswers[0] ?? '') ?? 0)

const choicesWithRight = (choices: string[], right: number): FillBlank => ({
  acceptedAnswers: [choices[right] ?? choices[0] ?? ''],
  choices,
})

/** A typed blank's answers become its first choices, the first one right. */
export function asChoices(blank: FillBlank): FillBlank {
  const answers = blank.acceptedAnswers.filter((answer) => answer.trim())
  const choices = [...answers, '', ''].slice(
    0,
    Math.min(BLANK_MAX_CHOICES, Math.max(2, answers.length)),
  )
  return choicesWithRight(choices, 0)
}

/** A choice blank becomes typed, accepting its right choice. */
export const asTyped = (blank: FillBlank): FillBlank => ({
  acceptedAnswers: [blank.acceptedAnswers[0] ?? ''],
})

export const setChoice = (blank: FillBlank, index: number, text: string): FillBlank =>
  choicesWithRight(replaceAt(blank.choices ?? [], index, text), rightChoice(blank))

export const markRight = (blank: FillBlank, index: number): FillBlank =>
  choicesWithRight(blank.choices ?? [], index)

export const addChoice = (blank: FillBlank): FillBlank =>
  choicesWithRight([...(blank.choices ?? []), ''], rightChoice(blank))

export function removeChoice(blank: FillBlank, index: number): FillBlank {
  const choices = blank.choices ?? []
  if (choices.length <= 2) return blank
  const right = rightChoice(blank)
  return choicesWithRight(
    without(choices, index),
    right === index ? 0 : right - Number(index < right),
  )
}
