import { describe, it, expect } from 'vitest'
import { frac } from '@/infra/math/equation/equation_fraction'
import { parseEquation } from '@/infra/math/equation/equation_parse'
import { applyOperation, applyOperations } from '@/infra/math/equation/equation_apply'
import { equationLatex, operationLatex } from '@/infra/math/equation/equation_latex'
import {
  getSolution,
  getUnhelpfulReason,
  isHelpful,
  stepsLeft,
} from '@/infra/math/equation/equation_solver'
import { generateOptions } from '@/infra/math/equation/equation_options'
import { analyzeEquation, substitutionCheck } from '@/infra/math/equation/equation_analysis'
import type { Equation, EquationOperation } from '@/infra/math/equation/equation_types'

const eq = parseEquation
const line = (e: Equation | null) => {
  if (!e) return null
  const { left, right } = equationLatex(e)
  return `${left} = ${right}`
}
const addNumber = (n: number, d = 1): EquationOperation => ({
  kind: 'add_number',
  value: frac(n, d),
})
const addX = (n: number): EquationOperation => ({ kind: 'add_x', value: frac(n) })
const multiply = (n: number): EquationOperation => ({ kind: 'multiply', value: frac(n) })
const divide = (n: number): EquationOperation => ({ kind: 'divide', value: frac(n) })
const COLLECT: EquationOperation = { kind: 'collect' }

/** Follow the first helpful option each turn; must reach x = k. */
function solveByHelpfulOptions(start: Equation, seed: string) {
  let state = start
  for (let step = 0; step < 10; step++) {
    if (getSolution(state)) return { state, step }
    const options = generateOptions(state, `${seed}:${step}`)
    const helpful = options.find((op) => isHelpful(state, op))
    if (!helpful) throw new Error(`no helpful option for ${line(state)}`)
    state = applyOperation(state, helpful)!
  }
  return { state, step: 10 }
}

describe('applyOperation', () => {
  it('merges into the single like term and keeps the rest as typed', () => {
    expect(line(applyOperation(eq('2x + 3 = x + 8'), addNumber(-3)))).toBe('2x = x + 5')
    expect(line(applyOperation(eq('2x + 3 - x = 5 + 4'), addNumber(-3)))).toBe('2x - x = 5 + 4 - 3')
    expect(line(applyOperation(eq('x - 5 = 0'), addNumber(5)))).toBe('x = 5')
    expect(line(applyOperation(eq('2x = 6'), addX(-2)))).toBe('0 = 6 - 2x')
  })

  it('combines like terms on each side', () => {
    expect(line(applyOperation(eq('2x + 3 - x = 5 + 4'), COLLECT))).toBe('x + 3 = 9')
    expect(line(applyOperation(eq('x + 2 - x = 7'), COLLECT))).toBe('2 = 7')
  })

  it('multiplies and divides every term', () => {
    expect(line(applyOperation(eq('x/2 + 1 = 4'), multiply(2)))).toBe('x + 2 = 8')
    expect(line(applyOperation(eq('2x + 4 = 6'), divide(2)))).toBe('x + 2 = 3')
    expect(line(applyOperation(eq('2x = 7'), divide(2)))).toBe('x = \\frac{7}{2}')
    expect(applyOperation(eq('2x = 7'), divide(0))).toBeNull()
    expect(applyOperation(eq('2x = 7'), multiply(1))).toBeNull()
  })

  it('replays a list of operations', () => {
    expect(getSolution(applyOperations(eq('2x + 3 = x + 8'), [addX(-1), addNumber(-3)])!)).toEqual(
      frac(5),
    )
  })
})

describe('solver', () => {
  it('detects x on either side', () => {
    expect(getSolution(eq('x = 5'))).toEqual(frac(5))
    expect(getSolution(eq('-3 = x'))).toEqual(frac(-3))
    expect(getSolution(eq('x = 5 + 1'))).toBeNull()
    expect(getSolution(eq('2x = 10'))).toBeNull()
  })

  it('counts the fewest steps left', () => {
    expect(stepsLeft(eq('2x = 10'))).toBe(1)
    expect(stepsLeft(eq('2x + 3 = x + 8'))).toBe(2)
    expect(stepsLeft(eq('2x - 5 = 0'))).toBe(2)
    expect(stepsLeft(eq('3(x - 2) = 2x + 1'))).toBe(Infinity)
  })

  it('calls any move toward x = k helpful', () => {
    expect(isHelpful(eq('2x - 5 = 0'), addNumber(5))).toBe(true)
    expect(isHelpful(eq('0 = -x + 5'), addX(1))).toBe(true)
    expect(isHelpful(eq('2x + 3 - x = 5 + 4'), COLLECT)).toBe(true)
    expect(isHelpful(eq('2x + 3 = x + 8'), addNumber(3))).toBe(false)
    expect(isHelpful(eq('2x = 10'), divide(10))).toBe(false)
  })

  it('explains why a move did not help', () => {
    expect(getUnhelpfulReason(eq('2x + 3 = x + 8'), addX(1))).toBe('variable')
    expect(getUnhelpfulReason(eq('2x + 3 = x + 8'), addNumber(3))).toBe('number')
    expect(getUnhelpfulReason(eq('2x = 10'), divide(10))).toBe('divide')
  })
})

describe('generateOptions', () => {
  const EQUATIONS = [
    '2x + 3 = x + 8',
    '3x - 4 = 11',
    '7 = 2x - 1',
    '-2x + 5 = 3x',
    '5x = 15',
    '2x - 5 = 0',
    '0 = -x + 5',
    '2x + 3 - x = 5 + 4',
    'x/2 + 1 = 4',
    '0.5x = 3',
    '\\frac{2x}{3} = 4',
    '4x + 2 = 2x + 8 - x',
  ]

  it('always mixes helpful and unhelpful options', () => {
    for (const source of EQUATIONS) {
      const start = eq(source)
      for (let seed = 0; seed < 15; seed++) {
        const options = generateOptions(start, String(seed))
        const helpful = options.filter((op) => isHelpful(start, op))
        expect(options, source).toHaveLength(3)
        expect(helpful.length, source).toBeGreaterThanOrEqual(1)
        expect(helpful.length, source).toBeLessThanOrEqual(2)
        expect(new Set(options.map((op) => operationLatex(op) ?? op.kind)).size).toBe(3)
      }
    }
  })

  it('reaches x = k by following helpful options', () => {
    for (const source of EQUATIONS) {
      const start = eq(source)
      const { state } = solveByHelpfulOptions(start, 'path')
      const analysis = analyzeEquation(source)
      expect(analysis.ok, source).toBe(true)
      expect(getSolution(state), source).toEqual(analysis.ok && analysis.solution)
    }
  })

  it('is deterministic per seed', () => {
    expect(generateOptions(eq('2x + 3 = x + 8'), 'b:0:0')).toEqual(
      generateOptions(eq('2x + 3 = x + 8'), 'b:0:0'),
    )
  })
})

describe('analyzeEquation', () => {
  it('accepts solvable linear equations', () => {
    const result = analyzeEquation('2x + 3 - x = 5 + 4')
    expect(result).toMatchObject({ ok: true, solution: frac(6), steps: 2 })
  })

  it('rejects what the solver cannot do yet', () => {
    const errors = [
      '2x + 3',
      '2 = 4',
      'x^2 = 4',
      'sqrt(x) = 3',
      '2x = 2x + 1',
      'x = 5',
      '3(x-2) = 1',
    ]
    for (const source of errors) expect(analyzeEquation(source).ok, source).toBe(false)
  })
})

describe('substitutionCheck', () => {
  it('plugs x into the equation as typed', () => {
    expect(substitutionCheck(eq('2x + 3 = x + 8'), frac(5))).toEqual({
      substituted: { left: '2 \\cdot \\left(5\\right) + 3', right: '\\left(5\\right) + 8' },
      evaluated: { left: '13', right: '13' },
      holds: true,
    })
  })
})
