// @vitest-environment jsdom
import React, { useState } from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import enMessages from '../../../src/i18n/en.json'
import { formatExerciseContextMessage } from '@/infra/llm/exercise-context'
import { buildSupportUserPrompt } from '@/infra/llm/services/support-generation-prompt-builder'
import type { PlanePoint } from '@/infra/math/points/points_marking'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import { QuestionAxisBlockSchema } from '@/server/payload/collections/Exercises/schemas'
import { I18nProvider } from '@/ui/shared/providers/I18n'
import { ExerciseRenderer } from '@/ui/shared/exerciserenderer/ExerciseRenderer'
import { AxisPointsQuestion } from '@/ui/shared/exerciserenderer/questions/AxisPointsQuestion'
import type { MarkingBoardProps } from '@/ui/shared/exerciserenderer/questions/AxisPointsQuestion/MarkingBoard'
import {
  useMarkingLayer,
  type MarkSlot,
} from '@/ui/shared/exerciserenderer/questions/AxisPointsQuestion/useMarkingLayer'
import type {
  CheckResult,
  ContentBlock,
  MarkPointsBlock,
  UserAnswer,
} from '@/ui/shared/exerciserenderer/types'
import {
  checkQuestionAnswer,
  formatMarkedPoints,
  getInitialAnswer,
  readMarkedPoints,
  type AnswerErrorMessages,
} from '@/ui/shared/exerciserenderer/utils/answerChecking'

// JSXGraph does not run in jsdom: the board is a stub that exposes its props.
const board = vi.hoisted(() => ({ props: null as MarkingBoardProps | null }))
vi.mock('@/ui/shared/exerciserenderer/questions/AxisPointsQuestion/MarkingBoard', () => ({
  MarkingBoard: (props: MarkingBoardProps) => {
    board.props = props
    return <div data-testid="marking-board" />
  },
}))
vi.mock('@/ui/shared/exerciserenderer/blocks/AxisRenderer', () => ({
  AxisRenderer: () => <div data-testid="axis-picture" />,
}))
vi.mock('@/ui/shared/exerciserenderer/blocks/RichTextRenderer', () => ({
  RichTextRenderer: ({ block }: { block: { value: string } }) => <div>{block.value}</div>,
}))

const t = (key: string) => key
const messages = new Proxy({} as AnswerErrorMessages, { get: (_, key) => String(key) })
const markBlock = () => ExerciseBlockDefaults.question_axis_points() as MarkPointsBlock
const points = (answer: UserAnswer) => readMarkedPoints(answer, 2)

let latest: UserAnswer = { type: 'points', points: [] }

function Harness({ block, checkResult = null, disabled = false }: HarnessProps) {
  const [answer, setAnswer] = useState<UserAnswer>(latest)
  const onChange = (next: UserAnswer) => {
    latest = next
    setAnswer(next)
  }
  return (
    <AxisPointsQuestion
      question={block}
      answer={answer}
      onChange={onChange}
      disabled={disabled}
      checkResult={checkResult}
      t={t}
    />
  )
}
interface HarnessProps {
  block: MarkPointsBlock
  checkResult?: CheckResult | null
  disabled?: boolean
}

const play = (block: MarkPointsBlock, start: Array<PlanePoint | null>, props = {}) => {
  latest = { type: 'points', points: start }
  render(<Harness block={block} {...props} />)
}
const place = (point: PlanePoint) => act(() => board.props!.onPlace(point))

afterEach(cleanup)

describe('marking points', () => {
  it('fills the named points in turn, re-picks one, and grades them', async () => {
    const block = markBlock()
    play(block, [null, null])
    expect(latest).toEqual(getInitialAnswer(block))
    expect(screen.getByText('axisMarkTap')).toBeTruthy()

    place({ x: 2, y: 3 })
    place({ x: 1, y: -4 })
    expect(points(latest)).toEqual([
      { x: 2, y: 3 },
      { x: 1, y: -4 },
    ])
    expect(screen.getByText('axisMarkAdjust')).toBeTruthy()
    // A full board ignores more taps until a point is picked.
    place({ x: 0, y: 0 })
    expect(points(latest)[1]).toEqual({ x: 1, y: -4 })

    fireEvent.click(screen.getAllByRole('button', { name: 'axisMarkPick' })[1])
    place({ x: -4, y: 1 })
    expect(points(latest)).toEqual([
      { x: 2, y: 3 },
      { x: -4, y: 1 },
    ])
    expect((await checkQuestionAnswer(block, latest, messages)).isCorrect).toBe(true)
  })

  it('removes a point by its chip or a tap, and that slot is next', () => {
    play(markBlock(), [
      { x: 2, y: 3 },
      { x: -4, y: 1 },
    ])
    fireEvent.click(screen.getAllByRole('button', { name: 'axisMarkRemove' })[0])
    expect(points(latest)).toEqual([null, { x: -4, y: 1 }])
    act(() => board.props!.onRemove(1))
    place({ x: 5, y: 5 })
    expect(points(latest)).toEqual([null, { x: 5, y: 5 }])
    act(() => board.props!.onMove(1, { x: -4, y: 1 }))
    expect(points(latest)[1]).toEqual({ x: -4, y: 1 })
  })

  it('after Check colors each point and notes swapped coordinates', async () => {
    const block = markBlock()
    const answer: UserAnswer = {
      type: 'points',
      points: [
        { x: 3, y: 2 },
        { x: -4, y: 1 },
      ],
    }
    const result = await checkQuestionAnswer(block, answer, messages)
    expect(result).toEqual({ isCorrect: false, message: '1/2' })
    play(block, answer.points, { checkResult: result })
    expect(board.props!.slots.map((slot) => slot.result)).toEqual([false, true])
    expect(screen.getByText('axisNoteSwapped')).toBeTruthy()
  })

  it('locks the board once right', () => {
    play(
      markBlock(),
      [
        { x: 2, y: 3 },
        { x: -4, y: 1 },
      ],
      { disabled: true, checkResult: { isCorrect: true } },
    )
    expect(board.props!.disabled).toBe(true)
    expect(screen.queryByText('axisMarkAdjust')).toBeNull()
    expect(screen.queryByRole('button', { name: 'axisMarkRemove' })).toBeNull()
  })

  it('reads saved answers safely and prints them for the tutor', async () => {
    const block = markBlock()
    const saved = { type: 'points', points: [{ x: 2, y: 'x' }, { x: 1, y: 1 }, 7] } as UserAnswer
    expect(points(saved)).toEqual([null, { x: 1, y: 1 }])
    expect(points({ type: 'free_response', value: '' })).toEqual([null, null])
    expect(formatMarkedPoints(block, saved)).toBe('A(?), B(1, 1)')
    const empty = await checkQuestionAnswer(block, { type: 'points', points: [] }, messages)
    expect(empty.message).toBe('selectAnAnswer')
  })
})

describe('the exercise renderer', () => {
  it('asks a marking axis as a question and keeps a plain axis a picture', async () => {
    const content = {
      blocks: [markBlock(), ExerciseBlockDefaults.question_axis()] as unknown as ContentBlock[],
    }
    render(
      <I18nProvider locale="en" messages={enMessages}>
        <ExerciseRenderer content={content} />
      </I18nProvider>,
    )
    expect(screen.getByTestId('axis-picture')).toBeTruthy()
    expect(screen.queryAllByText('Correct!')).toHaveLength(0)
    place({ x: 2, y: 3 })
    place({ x: -4, y: 1 })
    await act(async () => fireEvent.click(screen.getByText('Check Answer')))
    // On the card and in the all-correct banner.
    expect(screen.getAllByText('Correct!').length).toBeGreaterThan(0)
  })
})

describe('the board layer', () => {
  // Screen pixels are ten times board units, so a tap at [21, 29] lands near (2.1, 2.9).
  function fakeBoard() {
    const handlers: Record<string, (e: unknown) => void> = {}
    const drawn: Array<{ x: number; y: number; attrs: Record<string, unknown> }> = []
    const fake = {
      suspendUpdate: () => {},
      unsuspendUpdate: () => {},
      create: (_: string, [x, y]: number[], attrs: Record<string, unknown>) => {
        const point = {
          x,
          y,
          attrs,
          X: () => point.x,
          Y: () => point.y,
          hasPoint: (sx: number, sy: number) =>
            Math.hypot(sx - point.x * 10, sy - point.y * 10) < 5,
        }
        drawn.push(point)
        return point
      },
      removeObject: () => {},
      on: (name: string, handler: (e: unknown) => void) => {
        handlers[name] = handler
      },
      off: (name: string) => {
        delete handlers[name]
      },
      getMousePosition: (e: { at: [number, number] }) => e.at,
      getUsrCoordsOfMouse: (e: { at: [number, number] }) => [1, e.at[0] / 10, e.at[1] / 10],
    }
    /** A press from one spot to another; `drag` runs in between, as JSXGraph moves a point. */
    const press = (from: [number, number], to = from, drag?: () => void) => {
      handlers.down({ at: from })
      drag?.()
      handlers.up({ at: to })
    }
    return { board: fake as unknown as JXG.Board, drawn, press }
  }

  const setup = (slots: MarkSlot[], disabled = false) => {
    const fake = fakeBoard()
    const calls = { onPlace: vi.fn(), onMove: vi.fn(), onRemove: vi.fn() }
    renderHook(() =>
      useMarkingLayer({
        board: fake.board,
        slots,
        snap: 1,
        bounds: { xMin: -6, xMax: 6, yMin: -6, yMax: 6 },
        disabled,
        ...calls,
      }),
    )
    return { ...fake, ...calls }
  }

  it('places a snapped point on a tap, and not outside the board or after a drag', () => {
    const { press, onPlace } = setup([{ name: 'A', point: null, result: null }])
    press([21, 29])
    expect(onPlace).toHaveBeenCalledWith({ x: 2, y: 3 })
    press([80, 0])
    press([0, 0], [30, 30])
    expect(onPlace).toHaveBeenCalledTimes(1)
  })

  it('removes a tapped point and moves a dragged one, snapped and kept on the board', () => {
    const { press, drawn, onRemove, onMove } = setup([
      { name: 'A', point: { x: 2, y: 3 }, result: null },
    ])
    press([20, 30])
    expect(onRemove).toHaveBeenCalledWith(0)
    // Let go at (9.6, 1.2), past the board's edge; the drawn point lags behind.
    press([20, 30], [96, 12], () => {
      drawn[0].x = 5
      drawn[0].y = 2
    })
    expect(onMove).toHaveBeenCalledWith(0, { x: 6, y: 1 })
    // Grabbed off-center at (5.3, 2.3), the point keeps its offset from the pointer:
    // let go at (3.6, 0.6), it lands at (3.3, 0.3), so (3, 0) and not (4, 1).
    press([53, 23], [36, 6])
    expect(onMove).toHaveBeenLastCalledWith(0, { x: 3, y: 0 })
  })

  it('colors graded points and ignores presses when locked', () => {
    const { press, drawn, onPlace, onRemove } = setup(
      [
        { name: 'A', point: { x: 2, y: 3 }, result: true },
        { name: 'B', point: { x: 1, y: 1 }, result: false },
      ],
      true,
    )
    expect(drawn.map((point) => point.attrs.fillColor)).toEqual(['#16a34a', '#dc2626'])
    expect(drawn.every((point) => point.attrs.fixed)).toBe(true)
    press([20, 30])
    press([40, 40])
    expect(onRemove).not.toHaveBeenCalled()
    expect(onPlace).not.toHaveBeenCalled()
  })
})

describe('the block', () => {
  const issues = (block: unknown) =>
    QuestionAxisBlockSchema.safeParse(block).error?.issues.map((i) => i.message) ?? []

  it('saves only points that can be marked', () => {
    expect(issues(markBlock())).toEqual([])
    expect(issues(ExerciseBlockDefaults.question_axis())).toEqual([])
    const off = markBlock()
    expect(
      issues({ ...off, answer: { ...off.answer, points: [{ label: 'A', x: 9, y: 0 }] } }),
    ).toEqual(['Point A (9, 0) is outside the board'])
  })

  it('tells the tutor what to mark, and the hint writer where', () => {
    const block = markBlock()
    const hidden = { ...block, prompt: { ...block.prompt, value: 'Mark A and B' } }
    const context = formatExerciseContextMessage('Points', [hidden])
    expect(context).toContain('[Question: Mark points on axes] Mark A and B | Points to mark: A, B')
    expect(context).not.toContain('(2, 3)')
    expect(buildSupportUserPrompt({ block, targetFields: ['hints'] })).toContain(
      'A(2, 3), B(-4, 1)',
    )
  })
})
