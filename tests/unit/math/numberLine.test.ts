import { describe, expect, it } from 'vitest'
import { frac } from '@/infra/math/equation/equation_fraction'
import {
  checkBox,
  checkMark,
  lineTicks,
  numberLatex,
  numberLineAnswerKey,
  numberLineProblem,
  placeOnLine,
  valueKey,
} from '@/infra/math/numberline/numberline'

const line = (min: string, max: string, step: string) => ({
  kind: 'numberLine' as const,
  min,
  max,
  step,
})
const ticksOf = (min: string, max: string, step: string) => {
  const result = lineTicks(line(min, max, step))
  if (!result.ok) throw new Error(result.error)
  return result.ticks
}

describe('the line', () => {
  it('keeps ticks exact', () => {
    expect(ticksOf('0', '1', '1/3').map(valueKey)).toEqual(['0', '1/3', '2/3', '1'])
    expect(ticksOf('-1', '1', '0.5').map(valueKey)).toEqual(['-1', '-1/2', '0', '1/2', '1'])
  })

  it('explains numbers that make no line', () => {
    const error = (min: string, max: string, step: string) => {
      const result = lineTicks(line(min, max, step))
      return result.ok ? null : result.error
    }
    expect(error('0', 'x', '1')).toBe('Type the start, end and step as numbers')
    expect(error('0', '1', '0')).toBe('The step must be above 0')
    expect(error('2', '1', '1')).toBe('The end must be after the start')
    expect(error('0', '1', '0.3')).toBe('The steps must reach the end exactly')
    expect(error('0', '100', '1')).toBe('At most 41 ticks')
  })

  it('writes numbers the author’s way', () => {
    expect(numberLatex(frac(3, 2))).toBe(String.raw`\frac{3}{2}`)
    expect(numberLatex(frac(3, 2), 'mixed')).toBe(String.raw`1\frac{1}{2}`)
    expect(numberLatex(frac(-7, 4), 'mixed')).toBe(String.raw`-1\frac{3}{4}`)
    expect(numberLatex(frac(1, 4), 'decimal')).toBe('0.25')
    // No exact decimal: stays a fraction.
    expect(numberLatex(frac(1, 3), 'decimal')).toBe(String.raw`\frac{1}{3}`)
  })
})

describe('checking', () => {
  it('fills a box by value', () => {
    const tick = frac(1, 2)
    for (const typed of ['1/2', '0.5', '2/4', String.raw`\frac{1}{2}`]) {
      expect(checkBox(typed, tick)).toBe(true)
    }
    expect(checkBox('1/3', tick)).toBe(false)
    expect(checkBox('', tick)).toBe(false)
  })

  it('places a number between the ticks around it, or on its own tick', () => {
    const ticks = ticksOf('0', '1', '1/2')
    const third = frac(1, 3)
    expect(checkMark(0.1, third, ticks)).toBe(true)
    expect(checkMark(0.45, third, ticks)).toBe(true)
    expect(checkMark(0.6, third, ticks)).toBe(false)
    expect(checkMark(0.5, third, ticks)).toBe(false)
    expect(checkMark(0, third, ticks)).toBe(false)
    // On a tick: only that tick.
    expect(checkMark(0.5, frac(1, 2), ticks)).toBe(true)
    expect(checkMark(0.45, frac(1, 2), ticks)).toBe(false)
  })

  it('lands a press on a nearby tick, else where it is, inside the line', () => {
    const ticks = ticksOf('0', '1', '1/2')
    expect(placeOnLine(0.48, ticks, 0.03)).toBe(0.5)
    expect(placeOnLine(0.3333333, ticks, 0.03)).toBe(0.3333)
    expect(placeOnLine(1.2, ticks, 0.03)).toBe(1)
    expect(placeOnLine(-0.4, ticks, 0.03)).toBe(0)
  })
})

describe('the author check', () => {
  const spec = line('0', '1', '1/4')

  it('accepts a line with boxes and numbers to place', () => {
    expect(numberLineProblem(spec)).toBeNull()
    expect(numberLineProblem(spec, { blanks: ['1/4', '0.75'], marks: ['1/3'] })).toBeNull()
  })

  it('explains what is wrong', () => {
    const problem = (blanks: string[], marks: string[]) =>
      numberLineProblem(spec, { blanks, marks })
    expect(problem([], [])).toBe('Add a box to fill in or a number to place')
    expect(problem(['1/3'], [])).toBe('The box at 1/3 is not on a tick')
    expect(problem(['1/4', '2/8'], [])).toBe('Two boxes are on the same tick')
    expect(problem([], ['x'])).toBe('Type the number to place as a number, not "x"')
    expect(problem([], ['3/2'])).toBe('3/2 is not on the line')
    expect(problem([], ['1/3', '2/6'])).toBe('2/6 is placed twice')
    expect(numberLineProblem({ ...spec, hidden: ['1/3'] })).toBe('1/3 is not a tick of this line')
    expect(numberLineProblem({ ...line('0', '1', '1/3'), format: 'decimal' })).toBe(
      'These ticks have no exact decimal; write them as fractions',
    )
  })

  it('writes the answer key for hints', () => {
    expect(
      numberLineAnswerKey(spec, {
        kind: 'numberLine',
        blanks: ['3/4', '1/4'],
        marks: ['1/3', '1/2'],
      }),
    ).toBe(
      'Number line from 0 to 1, a tick every 1/4. The student fills in the boxes under 1/4, 3/4. ' +
        'The student places 1/3 (between 1/4 and 1/2), 1/2 (on its tick).',
    )
  })
})
