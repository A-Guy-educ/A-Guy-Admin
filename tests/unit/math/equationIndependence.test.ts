import { describe, it, expect } from 'vitest'
import { frac } from '@/infra/math/equation/equation_fraction'
import {
  recordStep,
  startProgress,
  toLevel,
  type StepOutcome,
} from '@/infra/math/equation/equation_independence'
import { parseEquation } from '@/infra/math/equation/equation_parse'
import { checkTypedSides, hintFor, parseOperation } from '@/infra/math/equation/equation_typed'

const eq = parseEquation

describe('parseOperation', () => {
  it('reads typed moves', () => {
    expect(parseOperation('+3')).toEqual({ kind: 'add_number', value: frac(3) })
    expect(parseOperation('−x')).toEqual({ kind: 'add_x', value: frac(-1) })
    expect(parseOperation('- 2x')).toEqual({ kind: 'add_x', value: frac(-2) })
    expect(parseOperation('+x^2')).toEqual({ kind: 'add_x2', value: frac(1) })
    expect(parseOperation('÷2')).toEqual({ kind: 'divide', value: frac(2) })
    expect(parseOperation(':3')).toEqual({ kind: 'divide', value: frac(3) })
    expect(parseOperation('×(-2)')).toEqual({ kind: 'multiply', value: frac(-2) })
    expect(parseOperation('*1/2')).toEqual({ kind: 'multiply', value: frac(1, 2) })
    expect(parseOperation('\\div 4')).toEqual({ kind: 'divide', value: frac(4) })
  })

  it('names what is wrong with a move it cannot use', () => {
    expect(parseOperation('3')).toBe('unreadable')
    expect(parseOperation('+')).toBe('unreadable')
    expect(parseOperation('+x+3')).toBe('term')
    expect(parseOperation('+x^3')).toBe('term')
    expect(parseOperation('÷x')).toBe('byNumber')
    expect(parseOperation('×0')).toBe('zero')
  })
})

describe('checkTypedSides', () => {
  const expected = eq('2x = x + 5')

  it('accepts any form with the same value', () => {
    expect(checkTypedSides({ left: '2x', right: 'x+5' }, expected)).toEqual({
      wrong: [],
      unreadable: false,
    })
    expect(checkTypedSides({ left: 'x + x', right: '5 + x' }, expected).wrong).toEqual([])
    expect(checkTypedSides({ right: '\\frac{10+2x}{2}' }, expected).wrong).toEqual([])
  })

  it('names the sides that are off', () => {
    expect(checkTypedSides({ left: '2x', right: 'x+8' }, expected).wrong).toEqual(['right'])
    expect(checkTypedSides({ left: '2x+3', right: 'x' }, expected).wrong).toEqual(['left', 'right'])
    expect(checkTypedSides({ left: '', right: 'x+5' }, expected)).toEqual({
      wrong: ['left'],
      unreadable: true,
    })
  })
})

describe('hintFor', () => {
  it('words the hint after the move that helps', () => {
    expect(hintFor(eq('x + 3 = 8'))).toBe('constants')
    expect(hintFor(eq('3x = 12'))).toBe('coefficient')
    expect(hintFor(eq('3(x - 2) = 9'))).toBe('commonFactor')
    expect(hintFor(eq('\\frac{x}{2} + \\frac{x}{3} = 5'))).toBe('fractions')
    expect(hintFor(eq('x^2 = 9'))).toBe('sqrt')
    expect(hintFor(eq('x = 5'))).toBeNull()
  })
})

describe('independence levels', () => {
  const clean: StepOutcome = { helpful: true, hinted: false, attempts: 0 }
  const hinted: StepOutcome = { helpful: true, hinted: true, attempts: 0 }
  const play = (level: 1 | 2 | 3 | 4, steps: StepOutcome[], auto = true) =>
    steps.reduce(
      (acc, step) => {
        const { progress, change } = recordStep(acc.progress, step, auto)
        return { progress, changes: [...acc.changes, change] }
      },
      { progress: startProgress(level), changes: [] as Array<string | null> },
    )

  it('moves up after two clean steps and down after three struggling ones', () => {
    expect(play(1, [clean, clean]).progress.level).toBe(2)
    expect(play(1, [clean, clean]).changes).toEqual([null, 'up'])
    expect(play(3, [hinted, { ...clean, attempts: 2 }, { ...clean, helpful: false }])).toEqual({
      progress: startProgress(2),
      changes: [null, null, 'down'],
    })
  })

  it('needs the steps in a row, stays within 1–4, and holds still without auto', () => {
    expect(play(1, [clean, hinted, clean]).progress).toEqual({ level: 1, clean: 1, struggling: 0 })
    expect(play(4, [clean, clean]).progress.level).toBe(4)
    expect(play(1, [hinted, hinted, hinted]).progress.level).toBe(1)
    expect(play(2, [clean, clean], false).progress.level).toBe(2)
    expect([toLevel(0), toLevel(7), toLevel(2.4), toLevel('3')]).toEqual([1, 4, 2, 1])
  })
})
