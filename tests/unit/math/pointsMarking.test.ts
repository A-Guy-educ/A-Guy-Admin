import { describe, expect, it } from 'vitest'
import {
  checkMarks,
  formatMarkPoints,
  formatPoint,
  markPointsProblem,
  snapPoint,
  snapValue,
  type MarkPoint,
} from '@/infra/math/points/points_marking'

const BOARD = { xMin: -6, xMax: 6, yMin: -6, yMax: 6 }
const named: MarkPoint[] = [
  { label: 'A', x: 2, y: 3 },
  { label: 'B', x: -4, y: 1 },
]

describe('snapping', () => {
  it('rounds to the step without float noise', () => {
    expect(snapValue(2.4, 1)).toBe(2)
    expect(snapValue(-2.6, 1)).toBe(-3)
    expect(snapValue(1.3, 0.5)).toBe(1.5)
    expect(snapValue(0.1 + 0.2, 0.1)).toBe(0.3)
    expect(snapPoint({ x: 1.74, y: -0.26 }, 0.5)).toEqual({ x: 1.5, y: -0.5 })
  })
})

describe('checking marked points', () => {
  it('needs each named point on its own spot', () => {
    expect(
      checkMarks(named, [
        { x: 2, y: 3 },
        { x: -4, y: 1 },
      ]),
    ).toEqual({
      results: [true, true],
      right: 2,
      swapped: [],
    })
    // Right spots, wrong names.
    expect(
      checkMarks(named, [
        { x: -4, y: 1 },
        { x: 2, y: 3 },
      ]).right,
    ).toBe(0)
  })

  it('leaves empty slots ungraded', () => {
    expect(checkMarks(named, [{ x: 2, y: 3 }, null]).results).toEqual([true, null])
  })

  it('accepts unnamed points in any order, each once', () => {
    const unnamed: MarkPoint[] = [
      { x: 1, y: 1 },
      { x: -1, y: 1 },
    ]
    expect(
      checkMarks(unnamed, [
        { x: -1, y: 1 },
        { x: 1, y: 1 },
      ]).right,
    ).toBe(2)
    expect(
      checkMarks(unnamed, [
        { x: 1, y: 1 },
        { x: 1, y: 1 },
      ]).results,
    ).toEqual([true, false])
  })

  it('spots x and y the wrong way round', () => {
    expect(
      checkMarks(named, [
        { x: 3, y: 2 },
        { x: 1, y: -4 },
      ]).swapped,
    ).toEqual([0, 1])
    // (2, 2) swapped is itself, so a wrong point there is not a swap.
    expect(checkMarks([{ label: 'C', x: 2, y: 2 }], [{ x: 1, y: 2 }]).swapped).toEqual([])
    expect(checkMarks([{ x: 1, y: 4 }], [{ x: 4, y: 1 }]).swapped).toEqual([0])
  })
})

describe('the author check', () => {
  it('accepts points on the board and the grid', () => {
    expect(markPointsProblem({ kind: 'points', points: named }, BOARD)).toBeNull()
    expect(
      markPointsProblem({ kind: 'points', points: [{ x: 1.5, y: -2 }], snap: 0.5 }, BOARD),
    ).toBeNull()
  })

  it('explains what is wrong', () => {
    const problem = (points: MarkPoint[], snap?: number) =>
      markPointsProblem({ kind: 'points', points, snap }, BOARD)
    expect(problem([])).toBe('Add a point for the student to mark')
    expect(problem(Array.from({ length: 7 }, (_, i) => ({ x: i - 3, y: 0 })))).toBe(
      'At most 6 points',
    )
    expect(problem([{ x: 1.5, y: 2 }])).toBe(
      'Point 1 (1.5, 2) is between the grid steps of 1 that taps snap to',
    )
    expect(problem([{ label: 'A', x: 7, y: 0 }])).toBe('Point A (7, 0) is outside the board')
    expect(problem([{ x: Number.NaN, y: 0 }])).toBe('Point 1 needs both coordinates')
    expect(
      problem([
        { label: 'A', x: 1, y: 0 },
        { label: 'A', x: 2, y: 0 },
      ]),
    ).toBe('Two points are named A')
    expect(
      problem([
        { x: 1, y: 0 },
        { x: 1, y: 0 },
      ]),
    ).toBe('Two points are at (1, 0)')
  })
})

describe('printing points', () => {
  it('prints coordinates and names', () => {
    expect(formatPoint({ x: -4, y: 1.5 })).toBe('(-4, 1.5)')
    expect(formatPoint({ x: -4, y: 1 }, '−')).toBe('(−4, 1)')
    expect(formatMarkPoints([...named, { x: 0, y: -2 }])).toBe('A(2, 3), B(-4, 1), 3(0, -2)')
  })
})
