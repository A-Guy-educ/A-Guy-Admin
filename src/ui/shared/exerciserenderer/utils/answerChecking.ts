/**
 * Answer Checking Utilities
 * Logic for checking user answers against correct answers
 */

import {
  isMarkPointsBlock,
  isNumberLineBlock,
  type MarkPointsBlock,
  type NumberLineBlock,
  type QuestionAlgebraBlock,
  type QuestionBlock,
  type QuestionFreeResponseBlock,
  type QuestionEquationBlock,
  type QuestionMatchingBlock,
  type SvgBlock,
  type UserAnswer,
  type CheckResult,
} from '../types'
import { applyMoves, stateSolutions } from '@/infra/math/equation/equation_solver'
import { dynamicEquationOf } from '@/infra/math/equation/equation_source'
import { algebraExpressionOf } from '@/infra/math/algebra/algebra_analysis'
import { isAlgebraDone, replayAlgebra } from '@/infra/math/algebra/algebra_solver'
import { checkBlanks, type FillBlank } from '@/infra/math/blanks/blanks_match'
import {
  blankTicks,
  checkBox,
  checkMark,
  lineTicks,
  markTargets,
} from '@/infra/math/numberline/numberline'
import {
  checkMarks,
  formatPoint,
  markLabel,
  type PlanePoint,
} from '@/infra/math/points/points_marking'
import { replaySystem, startSystem, systemStage } from '@/infra/math/system/system_moves'
import { readSavedMethod, readSavedMoves } from '@/infra/math/system/system_saved'
import { systemPairOf } from '@/infra/math/system/system_source'
import type { SystemMethod, SystemMove } from '@/infra/math/system/system_types'

export interface AnswerErrorMessages {
  invalidAnswerType: string
  selectTrueFalse: string
  noCorrectAnswer: string
  selectAnAnswer: string
  enterAnAnswer: string
  unknownVariant: string
  validationFailed: string
  validationError: string
  connectionError: string
}

/**
 * Check if a user's answer is correct for a given question
 */
export async function checkQuestionAnswer(
  question: QuestionBlock,
  answer: UserAnswer,
  messages: AnswerErrorMessages,
): Promise<CheckResult> {
  switch (question.type) {
    case 'question_select': {
      if (question.variant === 'true_false') {
        if (answer.type !== 'true_false') {
          return { isCorrect: false, message: messages.invalidAnswerType }
        }
        if (answer.value === null || answer.value === undefined) {
          return { isCorrect: false, message: messages.selectTrueFalse }
        }
        if (!question.answer.correctOptionId) {
          return { isCorrect: false, message: messages.noCorrectAnswer }
        }
        const userOptionId = answer.value ? 'true' : 'false'
        return {
          isCorrect: userOptionId === question.answer.correctOptionId,
        }
      } else if (question.variant === 'mcq') {
        if (answer.type !== 'mcq') {
          return { isCorrect: false, message: messages.invalidAnswerType }
        }
        if (answer.selectedIds.length === 0) {
          return { isCorrect: false, message: messages.selectAnAnswer }
        }
        const userIds = [...answer.selectedIds].sort()
        const correctIds = [...question.answer.correctOptionIds].sort()
        const isCorrect =
          userIds.length === correctIds.length && userIds.every((id, idx) => id === correctIds[idx])
        return { isCorrect }
      }
      return { isCorrect: false, message: messages.unknownVariant }
    }

    case 'question_free_response': {
      if (question.answer.blanks) return checkBlankAnswer(question.answer.blanks, answer, messages)
      if (answer.type !== 'free_response') {
        return { isCorrect: false, message: messages.invalidAnswerType }
      }
      const userValue = answer.value.trim()
      if (userValue === '') {
        return { isCorrect: false, message: messages.enterAnAnswer }
      }

      return validateFreeResponseOnServer(question, userValue, messages)
    }

    case 'question_table':
    case 'question_proof':
      // Table and proof validation is handled client-side in their components
      return { isCorrect: false, message: messages.invalidAnswerType }

    case 'question_matching': {
      if (answer.type !== 'matching') {
        return { isCorrect: false, message: messages.invalidAnswerType }
      }
      if (answer.connections.length === 0) {
        return { isCorrect: false, message: messages.selectAnAnswer }
      }
      return validateMatchingAnswer(question as QuestionMatchingBlock, answer.connections)
    }

    case 'question_equation': {
      if (question.mode === 'system') {
        if (answer.type !== 'system') {
          return { isCorrect: false, message: messages.invalidAnswerType }
        }
        if (readSystemAnswer(answer).moves.length === 0) {
          return { isCorrect: false, message: messages.selectAnAnswer }
        }
        return { isCorrect: isSystemSolved(question, answer) }
      }
      if (answer.type !== 'equation') {
        return { isCorrect: false, message: messages.invalidAnswerType }
      }
      if (answer.completedSteps === 0) {
        return { isCorrect: false, message: messages.selectAnAnswer }
      }
      return { isCorrect: isEquationSolved(question, answer) }
    }

    case 'question_algebra': {
      if (answer.type !== 'algebra') {
        return { isCorrect: false, message: messages.invalidAnswerType }
      }
      if (readAlgebraSteps(answer).length === 0) {
        return { isCorrect: false, message: messages.selectAnAnswer }
      }
      return { isCorrect: isAlgebraSolved(question, answer) }
    }

    case 'question_axis':
      if (isNumberLineBlock(question)) return checkNumberLineAnswer(question, answer, messages)
      if (!isMarkPointsBlock(question))
        return { isCorrect: false, message: messages.invalidAnswerType }
      return checkMarkedPoints(question, answer, messages)
  }
}

/**
 * Steps mode: every authored step is done. Dynamic mode: the chosen
 * operations leave x alone on one side (in every alternative, after a split).
 */
function isEquationSolved(
  question: QuestionEquationBlock,
  answer: Extract<UserAnswer, { type: 'equation' }>,
): boolean {
  if (question.mode !== 'dynamic') return answer.completedSteps >= question.steps.length
  const start = dynamicEquationOf(question)
  const final = start && applyMoves(start, answer.operations ?? [])
  return !!final && stateSolutions(final) !== null
}

/**
 * The method and moves of a system answer. Answers come back from browser
 * storage unvalidated, so moves are kept only up to the first unreadable one.
 */
export function readSystemAnswer(answer: UserAnswer): {
  method: SystemMethod | null
  moves: SystemMove[]
} {
  if (answer.type !== 'system') return { method: null, moves: [] }
  return { method: readSavedMethod(answer.method), moves: readSavedMoves(answer.moves) }
}

/** Every saved move replays and both x and y are found. */
export function isSystemSolved(question: QuestionEquationBlock, answer: UserAnswer): boolean {
  const pair = systemPairOf(question)
  const { moves } = readSystemAnswer(answer)
  if (!pair || !moves.length) return false
  const states = replaySystem(startSystem(pair), moves)
  const last = states.at(-1)
  return states.length === moves.length && !!last && systemStage(last) === 'done'
}

/**
 * The chosen line keys of an algebra answer. Answers come back from browser
 * storage unvalidated, so anything but a list of strings counts as no lines.
 */
export function readAlgebraSteps(answer: UserAnswer): string[] {
  if (answer.type !== 'algebra' || !Array.isArray(answer.steps)) return []
  return answer.steps.every((step) => typeof step === 'string') ? answer.steps : []
}

/** Every saved line replays as a correct move and the last one is finished. */
export function isAlgebraSolved(question: QuestionAlgebraBlock, answer: UserAnswer): boolean {
  const start = algebraExpressionOf(question)
  const steps = readAlgebraSteps(answer)
  if (!start || !steps.length) return false
  const played = replayAlgebra(start, question.technique, steps)
  const last = played.at(-1)
  return played.length === steps.length && !!last && isAlgebraDone(last.result, question.technique)
}

/**
 * What is in each blank of a fill-in answer. Answers come back from browser
 * storage unvalidated, and one saved before the question had blanks has none.
 */
export function readBlankValues(answer: UserAnswer): string[] {
  if (answer.type !== 'blanks' || !Array.isArray(answer.values)) return []
  return answer.values.map((value) => (typeof value === 'string' ? value : ''))
}

/** Right when every blank is; otherwise says how many are right, like matching. */
function checkBlankAnswer(
  blanks: FillBlank[],
  answer: UserAnswer,
  messages: AnswerErrorMessages,
): CheckResult {
  const values = readBlankValues(answer)
  if (!values.some((value) => value.trim())) {
    return { isCorrect: false, message: messages.enterAnAnswer }
  }
  const right = checkBlanks(blanks, values).filter(Boolean).length
  return right === blanks.length
    ? { isCorrect: true }
    : { isCorrect: false, message: `${right}/${blanks.length}` }
}

const isPlanePoint = (value: unknown): value is PlanePoint =>
  typeof value === 'object' &&
  value !== null &&
  Number.isFinite((value as PlanePoint).x) &&
  Number.isFinite((value as PlanePoint).y)

/**
 * The student's point in each slot of a marking question. Answers come back
 * from browser storage unvalidated, so anything unreadable is left unmarked.
 */
export function readMarkedPoints(answer: UserAnswer, count: number): Array<PlanePoint | null> {
  const saved = answer.type === 'points' && Array.isArray(answer.points) ? answer.points : []
  return Array.from({ length: count }, (_, i) => {
    const point = saved[i]
    return isPlanePoint(point) ? { x: point.x, y: point.y } : null
  })
}

/** Right when every point is in place; otherwise how many are, like matching. */
function checkMarkedPoints(
  question: MarkPointsBlock,
  answer: UserAnswer,
  messages: AnswerErrorMessages,
): CheckResult {
  const targets = question.answer.points
  const marked = readMarkedPoints(answer, targets.length)
  if (marked.every((point) => !point)) return { isCorrect: false, message: messages.selectAnAnswer }
  const { right } = checkMarks(targets, marked)
  return right === targets.length
    ? { isCorrect: true }
    : { isCorrect: false, message: `${right}/${targets.length}` }
}

/**
 * What is in each box and where each number was placed. Answers come back
 * from browser storage unvalidated, so anything unreadable is left empty.
 */
export function readNumberLineAnswer(
  answer: UserAnswer,
  boxes: number,
  marks: number,
): { values: string[]; marks: Array<number | null> } {
  const saved = answer.type === 'numberLine' ? answer : null
  const values = Array.isArray(saved?.values) ? saved.values : []
  const placed = Array.isArray(saved?.marks) ? saved.marks : []
  return {
    values: Array.from({ length: boxes }, (_, i) =>
      typeof values[i] === 'string' ? values[i] : '',
    ),
    marks: Array.from({ length: marks }, (_, i) => {
      const value = placed[i]
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    }),
  }
}

/** Right or wrong per box and per number placed (null while not placed). */
export function numberLineResults(question: NumberLineBlock, answer: UserAnswer) {
  const line = lineTicks(question.axis)
  const boxes = blankTicks(question.answer)
  const targets = markTargets(question.answer)
  const saved = readNumberLineAnswer(answer, boxes.length, targets.length)
  const ticks = line.ok ? line.ticks : []
  return {
    boxes: boxes.map((tick, i) => checkBox(saved.values[i], tick)),
    marks: targets.map((target, i) => {
      const placed = saved.marks[i]
      if (placed === null) return null
      return !!target && checkMark(placed, target, ticks)
    }),
  }
}

/** Right when every box and every number is; otherwise how many are, like matching. */
function checkNumberLineAnswer(
  question: NumberLineBlock,
  answer: UserAnswer,
  messages: AnswerErrorMessages,
): CheckResult {
  const saved = readNumberLineAnswer(
    answer,
    question.answer.blanks.length,
    question.answer.marks.length,
  )
  if (!saved.values.some((value) => value.trim()) && saved.marks.every((mark) => mark === null)) {
    return { isCorrect: false, message: messages.enterAnAnswer }
  }
  const results = numberLineResults(question, answer)
  const all = [...results.boxes, ...results.marks]
  const right = all.filter((result) => result === true).length
  return right === all.length
    ? { isCorrect: true }
    : { isCorrect: false, message: `${right}/${all.length}` }
}

/** `boxes: (1) 1/4, (2) ?; placed: 1/3 at 0.31`: the student's line for the tutor. */
export function formatNumberLineAnswer(question: NumberLineBlock, answer: UserAnswer): string {
  const { blanks, marks } = question.answer
  const saved = readNumberLineAnswer(answer, blanks.length, marks.length)
  const parts = []
  if (blanks.length) {
    const typed = saved.values.map((value, i) => `(${i + 1}) ${value.trim() || '?'}`)
    parts.push(`boxes: ${typed.join(', ')}`)
  }
  if (marks.length) {
    const placed = marks.map((mark, i) => `${mark} at ${saved.marks[i] ?? '?'}`)
    parts.push(`placed: ${placed.join(', ')}`)
  }
  return parts.join('; ')
}

/** `A(2, 3), B(?)`: the student's points for the tutor. */
export function formatMarkedPoints(question: MarkPointsBlock, answer: UserAnswer): string {
  const targets = question.answer.points
  return readMarkedPoints(answer, targets.length)
    .map((point, i) => `${markLabel(targets[i], i)}${point ? formatPoint(point) : '(?)'}`)
    .join(', ')
}

/**
 * True when an answer change is graded on the spot, without a Check button
 */
export function isAutoGradedAnswer(question: QuestionBlock, answer: UserAnswer): boolean {
  if (question.type === 'question_equation') {
    if (question.mode === 'system') return isSystemSolved(question, answer)
    return answer.type === 'equation' && isEquationSolved(question, answer)
  }
  if (question.type === 'question_algebra') return isAlgebraSolved(question, answer)
  return (
    question.type === 'question_select' && answer.type === 'true_false' && answer.value !== null
  )
}

/**
 * Validate matching answer by comparing user connections to correct pairs
 */
function validateMatchingAnswer(
  question: QuestionMatchingBlock,
  connections: Array<{ leftId: string; rightId: string }>,
): CheckResult {
  const correctPairs = question.correctPairs
  const userPairSet = new Set(connections.map((c) => `${c.leftId}:${c.rightId}`))
  const correctPairSet = new Set(correctPairs.map((p) => `${p.optionId}:${p.matchId}`))

  if (userPairSet.size === correctPairSet.size) {
    let allMatch = true
    for (const pair of userPairSet) {
      if (!correctPairSet.has(pair)) {
        allMatch = false
        break
      }
    }
    if (allMatch) return { isCorrect: true }
  }

  let correctCount = 0
  for (const pair of userPairSet) {
    if (correctPairSet.has(pair)) correctCount++
  }

  return {
    isCorrect: false,
    message: `${correctCount}/${correctPairs.length}`,
  }
}

/**
 * Validate free-response answer via server endpoint (DB normalization + LLM fallback)
 */
async function validateFreeResponseOnServer(
  question: QuestionFreeResponseBlock,
  studentAnswer: string,
  messages: AnswerErrorMessages,
): Promise<CheckResult> {
  try {
    const response = await fetch('/api/exercises/validate-answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        questionId: question.id,
        questionText: question.prompt.value,
        acceptedAnswers: question.answer.acceptedAnswers,
        studentAnswer,
        questionType: question.type,
      }),
    })

    if (!response.ok) {
      return { isCorrect: false, message: messages.validationFailed }
    }

    const result = await response.json()

    if (!result.success) {
      return { isCorrect: false, message: result.error || messages.validationError }
    }

    return { isCorrect: result.data.isCorrect }
  } catch {
    return { isCorrect: false, message: messages.connectionError }
  }
}

/**
 * Check SVG hotspot answer (standalone — not part of QuestionBlock flow)
 */
export function checkSvgAnswer(
  block: SvgBlock,
  selectedHotspotIds: string[],
  messages: AnswerErrorMessages,
): CheckResult {
  if (!block.correctHotspotIds || block.correctHotspotIds.length === 0) {
    return { isCorrect: false, message: messages.noCorrectAnswer }
  }
  if (selectedHotspotIds.length === 0) {
    return { isCorrect: false, message: messages.selectAnAnswer }
  }

  const correctSet = new Set(block.correctHotspotIds)
  const userSet = new Set(selectedHotspotIds)

  if (correctSet.size !== userSet.size) return { isCorrect: false }
  for (const id of userSet) {
    if (!correctSet.has(id)) return { isCorrect: false }
  }
  return { isCorrect: true }
}

/**
 * Get initial SVG answer state
 */
export function getInitialSvgAnswer(): UserAnswer {
  return { type: 'svg', selectedHotspotIds: [] }
}

/**
 * Get initial answer state for a question
 */
export function getInitialAnswer(question: QuestionBlock): UserAnswer {
  switch (question.type) {
    case 'question_select':
      if (question.variant === 'true_false') {
        return { type: 'true_false', value: null }
      } else if (question.variant === 'mcq') {
        return { type: 'mcq', selectedIds: [] }
      }
      return { type: 'true_false', value: null } // fallback
    case 'question_free_response':
      return question.answer.blanks
        ? { type: 'blanks', values: question.answer.blanks.map(() => '') }
        : { type: 'free_response', value: '' }
    case 'question_table':
    case 'question_proof':
      return { type: 'table', cellValues: {} }
    case 'question_matching':
      return { type: 'matching', connections: [] }
    case 'question_equation':
      return question.mode === 'system'
        ? { type: 'system', method: null, moves: [] }
        : { type: 'equation', completedSteps: 0 }
    case 'question_algebra':
      return { type: 'algebra', steps: [] }
    case 'question_axis':
      if (isNumberLineBlock(question)) {
        return {
          type: 'numberLine',
          values: question.answer.blanks.map(() => ''),
          marks: question.answer.marks.map(() => null),
        }
      }
      return { type: 'points', points: question.answer.points.map(() => null) }
  }
}
