// @vitest-environment jsdom
import React from 'react'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GeometrySpecV1 } from '@/infra/contracts'
import { geometryRefLabel, type GeometryRef } from '@/infra/utils/graphics/geometry-refs'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'
import type { QuestionProofBlock } from '@/server/payload/collections/Exercises/types'
import { ProofQuestionDocView } from '@/ui/admin/LessonStudio/docViews/ProofQuestionDocView'
import { ProofQuestion } from '@/ui/shared/exerciserenderer/questions/ProofQuestion'
import { useProofLinks } from '@/ui/shared/exerciserenderer/questions/ProofQuestion/useProofLinks'

// JSXGraph does not run in jsdom: the drawing is a stub that exposes its props.
type DrawingProps = {
  highlight?: readonly GeometryRef[]
  onPick?: (ref: GeometryRef | null) => void
}
const drawing = vi.hoisted(() => ({ props: null as DrawingProps | null }))
vi.mock('@/ui/shared/exerciserenderer/blocks/GeometryRenderer', () => ({
  GeometryRenderer: (props: DrawingProps) => {
    drawing.props = props
    return <div data-testid="drawing" />
  },
}))

afterEach(() => {
  cleanup()
  drawing.props = null
})

const spec: GeometrySpecV1 = {
  kind: 'euclidean',
  canvas: { width: 400, height: 300 },
  elements: {
    points: [
      { name: 'K', x: 0, y: 0 },
      { name: 'L', x: 4, y: 0 },
      { name: 'M', x: 1, y: 3 },
      { name: 'X', x: 6, y: 0 },
      { name: 'Y', x: 10, y: 0 },
      { name: 'Z', x: 7, y: 3 },
    ],
    lines: [],
    circles: [],
    angles: [],
    triangles: [{ points: ['K', 'L', 'M'] }, { points: ['X', 'Y', 'Z'] }],
  },
}

const base = ExerciseBlockDefaults.question_proof()
// The default proof, plus a blank claim whose choices name different segments.
const block: QuestionProofBlock = {
  ...base,
  table: {
    ...base.table,
    rowsData: [...base.table.rowsData, ['', 'צלעות מתאימות']],
    answers: { ...base.table.answers, '4-0': '$KM = XZ$' },
    options: { ...base.table.options, '4-0': ['$KM = XZ$', '$LM = YZ$'] },
  },
  attachment: { kind: 'geometry', layout: 'textAbove', geometry: spec },
}

const lit = () => (drawing.props?.highlight ?? []).map(geometryRefLabel)
const linkedRows = (container: HTMLElement) =>
  [...container.querySelectorAll('tbody tr')].flatMap((row, i) =>
    row.hasAttribute('data-linked') ? [i] : [],
  )
const segment = (a: string, b: string): GeometryRef => ({ kind: 'segment', points: [a, b] })

function renderQuestion(cellValues: Record<string, string> = {}, question = block) {
  return render(
    <ProofQuestion
      question={question}
      answer={{ type: 'table', cellValues }}
      onChange={() => {}}
      checked={false}
      allCorrect={false}
      onCheckResult={() => {}}
      t={(key) => key}
    />,
  )
}

describe('a proof linked to its drawing', () => {
  it('lights up what the row the student points at names', () => {
    const { container } = renderQuestion()
    const rows = container.querySelectorAll('tbody tr')
    expect(lit()).toEqual([])

    fireEvent.pointerEnter(rows[2])
    expect(lit()).toEqual(['∠KLM', '∠XYZ'])
    expect(linkedRows(container)).toEqual([2])

    fireEvent.pointerEnter(rows[3])
    expect(lit()).toEqual(['△KLM', '△XYZ'])

    fireEvent.pointerLeave(container.querySelector('table')!)
    expect(lit()).toEqual([])
    expect(linkedRows(container)).toEqual([])
  })

  it('keeps the row the student tapped after the pointer leaves', () => {
    const { container } = renderQuestion()
    const rows = container.querySelectorAll('tbody tr')
    fireEvent.click(rows[0])
    fireEvent.pointerEnter(rows[1])
    expect(lit()).toEqual(['LM', 'YZ'])
    fireEvent.pointerLeave(container.querySelector('table')!)
    expect(lit()).toEqual(['KL', 'XY'])
  })

  it('reads a blank as the student chose it', () => {
    const rowFour = (container: HTMLElement) => container.querySelectorAll('tbody tr')[4]
    const empty = renderQuestion()
    fireEvent.pointerEnter(rowFour(empty.container))
    expect(lit()).toEqual([])
    cleanup()

    const chosen = renderQuestion({ '4-0': '$LM = YZ$' })
    fireEvent.pointerEnter(rowFour(chosen.container))
    expect(lit()).toEqual(['LM', 'YZ'])
  })

  it('lights up a tapped part and the rows that name it; a second tap clears it', () => {
    const { container } = renderQuestion({ '4-0': '$LM = YZ$' })
    act(() => drawing.props?.onPick?.(segment('Y', 'Z')))
    expect(lit()).toEqual(['YZ'])
    expect(linkedRows(container)).toEqual([1, 4])

    act(() => drawing.props?.onPick?.(segment('Z', 'Y')))
    expect(lit()).toEqual([])
    expect(linkedRows(container)).toEqual([])

    act(() => drawing.props?.onPick?.(segment('K', 'L')))
    act(() => drawing.props?.onPick?.(null))
    expect(linkedRows(container)).toEqual([])
  })

  it('shows the drawing with a hint, and nothing without a geometry sketch', () => {
    renderQuestion()
    expect(screen.getByTestId('drawing')).toBeTruthy()
    expect(screen.getByText('proofLinkHint')).toBeTruthy()
    cleanup()

    const { attachment: _none, ...plain } = block
    renderQuestion({}, plain)
    expect(screen.queryByTestId('drawing')).toBeNull()
  })

  it('previews an option while the list is open', () => {
    const { result } = renderHook(() => useProofLinks(block.table, {}, spec))
    act(() => result.current?.previewOption(String.raw`$\angle KLM = \angle XYZ$`))
    expect(result.current?.highlight.map(geometryRefLabel)).toEqual(['∠KLM', '∠XYZ'])
    act(() => result.current?.previewOption(null))
    expect(result.current?.highlight).toEqual([])
  })

  it('does nothing without a drawing', () => {
    const { result } = renderHook(() => useProofLinks(block.table, {}, undefined))
    expect(result.current).toBeNull()
  })
})

describe('the Studio view of a linked proof', () => {
  it('links rows with their correct answers, and options on hover', () => {
    const { container } = render(<ProofQuestionDocView block={block} />)
    const rows = container.querySelectorAll('tbody tr')
    fireEvent.pointerEnter(rows[4])
    expect(lit()).toEqual(['KM', 'XZ'])

    fireEvent.pointerEnter(within(rows[4] as HTMLElement).getByText('$LM = YZ$'))
    expect(lit()).toEqual(['LM', 'YZ'])
  })
})
