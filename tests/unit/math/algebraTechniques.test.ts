import { describe, it, expect } from 'vitest'
import { algebraCheck, analyzeAlgebra } from '@/infra/math/algebra/algebra_analysis'
import { generateAlgebraOptions } from '@/infra/math/algebra/algebra_options'
import {
  ALGEBRA_RULES,
  correctMoves,
  finalForm,
  isAlgebraDone,
  replayAlgebra,
} from '@/infra/math/algebra/algebra_solver'
import type { AlgebraTechnique } from '@/infra/math/algebra/algebra_types'
import { equivalent } from '@/infra/math/algebra/algebra_value'
import { fractionsEqual } from '@/infra/math/equation/equation_fraction'
import { exprLatex } from '@/infra/math/equation/equation_latex'
import { parseExpression } from '@/infra/math/equation/equation_parse'

function analyzed(source: string, technique: AlgebraTechnique) {
  const analysis = analyzeAlgebra(source, technique)
  if (!analysis.ok) throw new Error(analysis.error)
  return { result: exprLatex(analysis.result), steps: analysis.steps }
}

const errorOf = (source: string, technique: AlgebraTechnique) => {
  const analysis = analyzeAlgebra(source, technique)
  return analysis.ok ? null : analysis.error
}

const mistakesOf = (source: string, technique: AlgebraTechnique) =>
  ALGEBRA_RULES[technique].mistakes(parseExpression(source)).map((m) => ({
    line: exprLatex(m.result),
    reason: m.reason,
  }))

describe('opening brackets', () => {
  it('multiplies out and combines like terms', () => {
    expect(analyzed('3(x-2)+2(x+1)', 'expand')).toEqual({ result: '5x - 4', steps: 3 })
    expect(analyzed('(x+1)(x+2)', 'expand')).toEqual({ result: 'x^{2} + 3x + 2', steps: 2 })
    expect(analyzed('x-(2x-3)', 'expand')).toEqual({ result: '-x + 3', steps: 2 })
    expect(analyzed('-2(3-x)+5', 'expand')).toEqual({ result: '2x - 1', steps: 2 })
    expect(analyzed('2(3(x+1)-x)', 'expand')).toEqual({ result: '4x + 6', steps: 3 })
  })

  it('offers each bracket as its own move', () => {
    const moves = correctMoves(parseExpression('3(x-2)+2(x+1)'), 'expand').map((m) => m.key)
    expect(moves).toEqual(['3x - 6 + 2\\left(x + 1\\right)', '3\\left(x - 2\\right) + 2x + 2'])
  })

  it('knows the typical slips', () => {
    expect(mistakesOf('3(x-2)', 'expand')).toEqual(
      expect.arrayContaining([
        { line: '3x - 2', reason: 'multiplyEveryTerm' },
        { line: '3x + 6', reason: 'sign' },
      ]),
    )
    expect(mistakesOf('2x(x+4)', 'expand')).toContainEqual({
      line: '2x^{2} + 8',
      reason: 'wholeFactor',
    })
    expect(mistakesOf('(x+1)(x+2)', 'expand')).toContainEqual({
      line: 'x^{2} + 2',
      reason: 'multiplyEveryTerm',
    })
    expect(mistakesOf('3x-6+2x+2', 'expand')).toContainEqual({ line: '5x + 8', reason: 'sign' })
  })

  it('uses the short multiplication formulas', () => {
    expect(analyzed('(x+3)^2', 'expand')).toEqual({ result: 'x^{2} + 6x + 9', steps: 1 })
    expect(analyzed('(x+2)(x-2)', 'expand')).toEqual({ result: 'x^{2} - 4', steps: 1 })
    expect(analyzed('(x-3)^2-x(x-6)', 'expand')).toEqual({ result: '9', steps: 3 })
    const moves = correctMoves(parseExpression('(2x-1)^2'), 'expand')
    expect(moves.map((m) => [m.label.kind, m.key])).toEqual([
      ['squareFormula', '4x^{2} - 4x + 1'],
      ['expand', '4x^{2} - 2x - 2x + 1'],
    ])
    expect(mistakesOf('(x+3)^2', 'expand')).toEqual(
      expect.arrayContaining([
        { line: 'x^{2} + 9', reason: 'middleTerm' },
        { line: 'x^{2} + 3x + 9', reason: 'middleTerm' },
      ]),
    )
    expect(mistakesOf('(x+2)(x-2)', 'expand')).toContainEqual({ line: 'x^{2} + 4', reason: 'sign' })
  })

  it('explains what it cannot practice', () => {
    expect(errorOf('2x+3', 'expand')).toMatch(/Nothing to open/)
    expect(errorOf('\\frac{x+1}{2}', 'expand')).toMatch(/not supported yet/)
    expect(errorOf('2(x+1) = 4', 'expand')).toMatch(/without "="/)
  })
})

describe('common factor', () => {
  it('takes out the greatest common factor', () => {
    expect(analyzed('6x+9', 'factor')).toEqual({ result: '3\\left(2x + 3\\right)', steps: 1 })
    expect(analyzed('12x^3+18x^2-6x', 'factor').result).toBe('6x\\left(2x^{2} + 3x - 1\\right)')
    expect(analyzed('-5x-10', 'factor').result).toBe('-5\\left(x + 2\\right)')
  })

  it('accepts partial factors, then finishes the job', () => {
    const partial = correctMoves(parseExpression('4x^2-8x'), 'factor').map((m) => m.key)
    expect(partial).toContain('4\\left(x^{2} - 2x\\right)')
    const next = correctMoves(parseExpression('4(x^2-2x)'), 'factor').map((m) => m.key)
    expect(next).toContain('4x\\left(x - 2\\right)')
  })

  it('knows the typical slips', () => {
    expect(mistakesOf('6x+9', 'factor')).toEqual(
      expect.arrayContaining([
        { line: '3\\left(2x + 9\\right)', reason: 'divideEveryTerm' },
        { line: '3\\left(3x + 6\\right)', reason: 'divide' },
      ]),
    )
    expect(mistakesOf('x^2+x', 'factor')).toContainEqual({
      line: 'x\\left(x\\right)',
      reason: 'oneLeft',
    })
  })

  it('splits differences of squares, perfect squares and trinomials', () => {
    const results = {
      'x^2-4': '\\left(x - 2\\right)\\left(x + 2\\right)',
      'x^2-6x+9': '\\left(x - 3\\right)^{2}',
      'x^2-5x+6': '\\left(x - 2\\right)\\left(x - 3\\right)',
      '4x^2-9': '\\left(2x - 3\\right)\\left(2x + 3\\right)',
      '2x^2+x-3': '\\left(x - 1\\right)\\left(2x + 3\\right)',
      '2x^2-8': '2\\left(x - 2\\right)\\left(x + 2\\right)',
      'x^3-4x': 'x\\left(x - 2\\right)\\left(x + 2\\right)',
    }
    for (const [source, result] of Object.entries(results)) {
      expect(analyzed(source, 'factor').result, source).toBe(result)
    }
    expect(correctMoves(parseExpression('x^2-4'), 'factor')[0].label.kind).toBe(
      'differenceOfSquares',
    )
  })

  it('knows the typical quadratic slips', () => {
    expect(mistakesOf('x^2-4', 'factor')).toEqual(
      expect.arrayContaining([
        { line: '\\left(x - 2\\right)^{2}', reason: 'differenceOfSquares' },
        { line: '\\left(x - 4\\right)\\left(x + 4\\right)', reason: 'differenceOfSquares' },
      ]),
    )
    expect(mistakesOf('x^2-6x+9', 'factor')).toEqual(
      expect.arrayContaining([
        { line: '\\left(x + 3\\right)^{2}', reason: 'perfectSquare' },
        { line: '\\left(x - 3\\right)\\left(x + 3\\right)', reason: 'perfectSquare' },
      ]),
    )
    expect(mistakesOf('x^2-5x+6', 'factor')).toContainEqual({
      line: '\\left(x - 1\\right)\\left(x - 6\\right)',
      reason: 'trinomial',
    })
  })

  it('needs something to factor', () => {
    expect(errorOf('x+3', 'factor')).toMatch(/no common factor/)
    expect(errorOf('x^2+1', 'factor')).toMatch(/Nothing to factor/)
    expect(errorOf('x/2+1', 'factor')).toMatch(/sum of whole-number terms/)
  })
})

describe('reducing fractions', () => {
  it('factors, then cancels', () => {
    expect(analyzed('\\frac{2x+4}{3x+6}', 'reduce')).toEqual({ result: '\\frac{2}{3}', steps: 3 })
    expect(analyzed('(6x+9)/3', 'reduce')).toEqual({ result: '2x + 3', steps: 2 })
    expect(analyzed('\\frac{12x^3}{8x}', 'reduce')).toEqual({
      result: '\\frac{3x^{2}}{2}',
      steps: 1,
    })
    expect(analyzed('\\frac{4x^2-8x}{6x}', 'reduce').result).toBe(
      '\\frac{2\\left(x - 2\\right)}{3}',
    )
  })

  it('takes out −1 to match opposite brackets', () => {
    const { result, steps } = analyzed('\\frac{5x-10}{2-x}', 'reduce')
    expect({ result, steps }).toEqual({ result: '-5', steps: 3 })
  })

  it('knows the typical slips', () => {
    expect(mistakesOf('(2x+4)/2', 'reduce')).toContainEqual({
      line: 'x + 4',
      reason: 'cancelFactors',
    })
    expect(mistakesOf('\\frac{x+2}{3(x+2)}', 'reduce')).toEqual(
      expect.arrayContaining([
        { line: '0', reason: 'cancelLeavesOne' },
        { line: '\\frac{1}{3\\left(x + 2\\right)}', reason: 'cancelBoth' },
      ]),
    )
  })

  it('factors quadratics above and below the bar', () => {
    expect(analyzed('\\frac{x^2-4}{x-2}', 'reduce')).toEqual({ result: 'x + 2', steps: 2 })
    expect(analyzed('\\frac{x^2-6x+9}{2x-6}', 'reduce')).toEqual({
      result: '\\frac{x - 3}{2}',
      steps: 3,
    })
    expect(analyzed('\\frac{x^2-9}{x^2+3x}', 'reduce').result).toBe('\\frac{x - 3}{x}')
  })

  it('explains what it cannot reduce', () => {
    expect(errorOf('2x+4', 'reduce')).toMatch(/Type a fraction/)
    expect(errorOf('\\frac{x+1}{x+2}', 'reduce')).toMatch(/already reduced/)
    expect(errorOf('\\frac{x^3-1}{x-1}', 'reduce')).toMatch(/does not know yet/)
  })
})

// Plays every path end to end; slow under a parallel run.
describe('options', { timeout: 30_000 }, () => {
  const PRACTICE: Array<[AlgebraTechnique, string]> = [
    ['expand', '3(x-2)+2(x+1)'],
    ['expand', '(x-3)(2x+1)'],
    ['expand', '2x(x+4)-3(x-1)'],
    ['factor', '12x^3+18x^2-6x'],
    ['factor', '-5x-10'],
    ['reduce', '\\frac{2x+4}{3x+6}'],
    ['reduce', '\\frac{5x-10}{2-x}'],
    ['reduce', '\\frac{x^2+2x}{x}'],
    ['expand', '(x-3)^2-x(x-6)'],
    ['expand', '(2x+1)(2x-1)'],
    ['factor', '2x^2-8'],
    ['factor', 'x^2-6x+9'],
    ['factor', 'x^2-5x+6'],
    ['reduce', '\\frac{x^2-9}{x^2+3x}'],
    ['reduce', '\\frac{x^2-6x+9}{2x-6}'],
  ]

  it('mix correct lines with wrong ones on every step of every path', () => {
    for (const [technique, source] of PRACTICE) {
      let line = parseExpression(source)
      for (let step = 0; !isAlgebraDone(line, technique); step++) {
        for (const seed of ['a', 'b', 'c']) {
          const options = generateAlgebraOptions(line, technique, `${seed}:${step}`)
          expect(options.some((o) => o.correct)).toBe(true)
          expect(options.some((o) => !o.correct)).toBe(true)
          for (const option of options) {
            expect(equivalent(option.result, line)).toBe(option.correct)
          }
        }
        line = correctMoves(line, technique)[0].result
      }
    }
  })

  it('are the same for the same seed', () => {
    const line = parseExpression('3(x-2)+2(x+1)')
    const keys = (seed: string) => generateAlgebraOptions(line, 'expand', seed).map((o) => o.key)
    expect(keys('q1:0:0')).toEqual(keys('q1:0:0'))
  })
})

describe('replay and check', () => {
  it('replays saved lines and stops at one that is not a correct move', () => {
    const start = parseExpression('3(x-2)+2(x+1)')
    const keys = ['3x - 6 + 2\\left(x + 1\\right)', '3x - 6 + 2x + 2', '5x - 4']
    const played = replayAlgebra(start, 'expand', keys)
    expect(played.map((p) => p.label.kind)).toEqual(['expand', 'expand', 'collect'])
    expect(isAlgebraDone(played[2].result, 'expand')).toBe(true)
    expect(replayAlgebra(start, 'expand', ['3x - 2 + 2\\left(x + 1\\right)', keys[1]])).toEqual([])
  })

  it('checks the first and last lines with a number', () => {
    const start = parseExpression('\\frac{2x+4}{3x+6}')
    const result = finalForm(start, 'reduce')
    const check = result && algebraCheck(start, result)
    expect(check?.x).toEqual({ n: 2, d: 1 })
    expect(check && fractionsEqual(check.start.value, check.result.value)).toBe(true)
  })
})
