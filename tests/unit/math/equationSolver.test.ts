import { describe, it, expect } from 'vitest'
import { frac } from '@/infra/math/equation/equation_fraction'
import { parseEquation } from '@/infra/math/equation/equation_parse'
import { applyOperation } from '@/infra/math/equation/equation_apply'
import { equationLatex, operationLatex } from '@/infra/math/equation/equation_latex'
import {
  activeIndex,
  applyMoves,
  applyToState,
  getSolution,
  getUnhelpfulReason,
  isHelpful,
  stateSolutions,
  stepsLeft,
} from '@/infra/math/equation/equation_solver'
import { applyMove } from '@/infra/math/equation/equation_split'
import { generateOptions } from '@/infra/math/equation/equation_options'
import { analyzeEquation, substitutionCheck } from '@/infra/math/equation/equation_analysis'
import type { Fraction } from '@/infra/math/equation/equation_fraction'
import type {
  Equation,
  EquationOperation,
  EquationState,
} from '@/infra/math/equation/equation_types'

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

const FACTOR: EquationOperation = { kind: 'factor' }
const ZERO_PRODUCT: EquationOperation = { kind: 'zero_product' }
const SQRT: EquationOperation = { kind: 'sqrt' }
const lines = (state: EquationState | null) => state && state.map(line)
const ascending = (xs: Fraction[] | null | false) =>
  xs ? [...xs].sort((a, b) => a.n / a.d - b.n / b.d) : xs

/** Follow the first helpful option each turn, alternative by alternative; must solve. */
function solveByHelpfulOptions(start: Equation, seed: string) {
  let state: EquationState = [start]
  for (let step = 0; step < 12; step++) {
    if (stateSolutions(state)) return { state, step }
    const active = state[activeIndex(state)]
    const options = generateOptions(active, `${seed}:${step}`)
    const helpful = options.find((op) => isHelpful(active, op))
    if (!helpful) throw new Error(`no helpful option for ${line(active)}`)
    state = applyToState(state, helpful)!
  }
  return { state, step: 12 }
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
    expect(stateSolutions(applyMoves(eq('2x + 3 = x + 8'), [addX(-1), addNumber(-3)])!)).toEqual([
      frac(5),
    ])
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
    expect(stepsLeft(eq('3(x - 2) = 2x + 1'))).toBe(3)
    expect(stepsLeft(eq('x(x + 2) = x^2 + 6'))).toBe(3)
    expect(stepsLeft(eq('x^2 + 1 = 2x^2 - 1'))).toBe(Infinity)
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

// Plays many equations end to end; slow under a parallel run.
describe('generateOptions', { timeout: 30_000 }, () => {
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
    '3(x - 2) = 2x + 1',
    '3(x - 2) = 9',
    '2(x + 1) - 3(x - 2) = 5',
    '5 - (x + 3) = 2x',
    '4(2x - 1) = 3(x + 2)',
    '\\frac{x + 1}{2} = 3',
    '\\frac{x}{2} + \\frac{x + 1}{3} = 4',
    '\\frac{2(x - 1)}{3} = x - 2',
    'x(x + 2) = x^2 + 6',
    '(x + 3)^2 = x^2 + 15',
    'x^2 - 4 = 0',
    'x^2 = 9',
    '2x^2 - 8 = 0',
    '(x - 1)^2 = 4',
    'x^2 - 6x + 9 = 0',
    'x^2 - 5x + 6 = 0',
    'x^2 = 5x',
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
      const solutions = analysis.ok && analysis.solutions
      expect(ascending(stateSolutions(state)), source).toEqual(ascending(solutions))
    }
  })

  it('is deterministic per seed', () => {
    expect(generateOptions(eq('2x + 3 = x + 8'), 'b:0:0')).toEqual(
      generateOptions(eq('2x + 3 = x + 8'), 'b:0:0'),
    )
  })
})

describe('algebra inside equations', () => {
  const EXPAND: EquationOperation = { kind: 'expand' }

  it('opens every bracket on both sides', () => {
    expect(line(applyOperation(eq('2(x + 1) - 3(x - 2) = 5'), EXPAND))).toBe('2x + 2 - 3x + 6 = 5')
    expect(line(applyOperation(eq('5 - (x + 3) = 2x'), EXPAND))).toBe('5 - x - 3 = 2x')
    expect(applyOperation(eq('2x + 3 = 9'), EXPAND)).toBeNull()
    expect(operationLatex(EXPAND)).toBeNull()
  })

  it('cancels fractions when multiplying and keeps brackets when dividing', () => {
    expect(line(applyOperation(eq('\\frac{x}{2} + \\frac{x + 1}{3} = 4'), multiply(6)))).toBe(
      '3x + 2\\left(x + 1\\right) = 24',
    )
    expect(line(applyOperation(eq('\\frac{x + 1}{2} = 3'), multiply(2)))).toBe('x + 1 = 6')
    expect(line(applyOperation(eq('3(x - 2) = 9'), divide(3)))).toBe('x - 2 = 3')
  })

  it('offers clearing fractions and dividing by a common factor', () => {
    const labels = (source: string) =>
      generateOptions(eq(source), 'q').map((op) => operationLatex(op) ?? op.kind)
    expect(stepsLeft(eq('\\frac{x}{2} + \\frac{x + 1}{3} = 4'))).toBe(5)
    expect(isHelpful(eq('\\frac{x}{2} + \\frac{x + 1}{3} = 4'), multiply(6))).toBe(true)
    expect(isHelpful(eq('3(x - 2) = 9'), divide(3))).toBe(true)
    expect(labels('3(x - 2) = 2x + 1')).toContain('expand')
  })

  it('counts opening brackets as helpful even when another start is shorter', () => {
    expect(stepsLeft(eq('3(x - 2) = 9'))).toBe(2)
    expect(isHelpful(eq('3(x - 2) = 9'), EXPAND)).toBe(true)
  })

  it('explains slips with brackets and fractions', () => {
    expect(getUnhelpfulReason(eq('3(x - 2) = 9'), addNumber(2))).toBe('brackets')
    expect(getUnhelpfulReason(eq('\\frac{x + 1}{2} = 3'), divide(2))).toBe('fraction')
    expect(getUnhelpfulReason(eq('x/2 = 3'), divide(2))).toBe('divide')
  })
})

describe('quadratic equations', () => {
  it('splits a product equal to 0 into its factors', () => {
    expect(lines(applyMove(eq('x(x - 5) = 0'), ZERO_PRODUCT))).toEqual(['x = 0', 'x - 5 = 0'])
    expect(lines(applyMove(eq('(x - 3)^2 = 0'), ZERO_PRODUCT))).toEqual(['x - 3 = 0'])
    expect(lines(applyMove(eq('2(x - 1)(x + 4) = 0'), ZERO_PRODUCT))).toEqual([
      'x - 1 = 0',
      'x + 4 = 0',
    ])
    expect(applyMove(eq('x - 5 = 0'), ZERO_PRODUCT)).toBeNull()
    expect(applyMove(eq('x(x - 5) = 3'), ZERO_PRODUCT)).toBeNull()
  })

  it('takes the square root of both sides', () => {
    expect(lines(applyMove(eq('x^2 = 9'), SQRT))).toEqual(['x = 3', 'x = -3'])
    expect(lines(applyMove(eq('(x - 1)^2 = 4'), SQRT))).toEqual(['x - 1 = 2', 'x - 1 = -2'])
    expect(lines(applyMove(eq('(x - 3)^2 = 0'), SQRT))).toEqual(['x - 3 = 0'])
    expect(applyMove(eq('x^2 = -4'), SQRT)).toBeNull()
    expect(applyMove(eq('x^2 = 5'), SQRT)).toBeNull()
    expect(applyMove(eq('2x^2 = 8'), SQRT)).toBeNull()
  })

  it('factors the side opposite 0', () => {
    expect(line(applyOperation(eq('x^2 - 6x + 9 = 0'), FACTOR))).toBe(
      '\\left(x - 3\\right)^{2} = 0',
    )
    expect(line(applyOperation(eq('2x^2 - 8 = 0'), FACTOR))).toBe(
      '2\\left(x - 2\\right)\\left(x + 2\\right) = 0',
    )
    expect(applyOperation(eq('x^2 - 4 = 5'), FACTOR)).toBeNull()
    expect(applyOperation(eq('x^2 + 1 = 0'), FACTOR)).toBeNull()
  })

  it('moves x² terms and solves alternative by alternative', () => {
    expect(operationLatex({ kind: 'add_x2', value: frac(-1) })).toBe('-x^{2}')
    const state = applyMoves(eq('x^2 - 5x + 6 = 0'), [
      FACTOR,
      ZERO_PRODUCT,
      addNumber(2),
      addNumber(3),
    ])
    expect(lines(state)).toEqual(['x = 2', 'x = 3'])
    expect(stateSolutions(state!)).toEqual([frac(2), frac(3)])
  })

  it('finds every solution and the shortest path', () => {
    expect(analyzeEquation('x^2 - 4 = 0')).toMatchObject({
      ok: true,
      solutions: [frac(2), frac(-2)],
      steps: 2,
    })
    expect(analyzeEquation('x^2 - 6x + 9 = 0')).toMatchObject({ solutions: [frac(3)], steps: 3 })
    expect(analyzeEquation('(x + 3)^2 = x^2 + 15')).toMatchObject({ solutions: [frac(1)] })
    expect(analyzeEquation('4x^2 = 9')).toMatchObject({ solutions: [frac(3, 2), frac(-3, 2)] })
  })
})

describe('analyzeEquation', () => {
  it('accepts solvable linear equations', () => {
    const result = analyzeEquation('2x + 3 - x = 5 + 4')
    expect(result).toMatchObject({ ok: true, solutions: [frac(6)], steps: 2 })
  })

  it('rejects what the solver cannot do yet', () => {
    const errors = {
      '2x + 3': /exactly one "="/,
      '2 = 4': /Add the unknown/,
      'sqrt(x) = 3': /not supported yet/,
      '2x = 2x + 1': /x cancels out/,
      'x = 5': /Already solved/,
      'x^2 + 4 = 0': /No real solution/,
      'x^2 = 2': /not whole numbers or fractions/,
      'x^3 = 8': /Up to x²/,
    }
    for (const [source, error] of Object.entries(errors)) {
      const analysis = analyzeEquation(source)
      expect(analysis.ok ? null : analysis.error, source).toMatch(error)
    }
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
