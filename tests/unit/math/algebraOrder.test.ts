import { describe, it, expect } from 'vitest'
import { analyzeAlgebra } from '@/infra/math/algebra/algebra_analysis'
import { generateAlgebraOptions } from '@/infra/math/algebra/algebra_options'
import { lineLatex } from '@/infra/math/algebra/algebra_print'
import { ALGEBRA_RULES, correctMoves, isAlgebraDone } from '@/infra/math/algebra/algebra_solver'
import { fillsHole, lineStart, typedMove } from '@/infra/math/algebra/algebra_typed'
import type { AlgebraTechnique } from '@/infra/math/algebra/algebra_types'
import { arithmeticLatex, parseArithmetic } from '@/infra/math/algebra/arithmetic'
import { parseExpression } from '@/infra/math/equation/equation_parse'
import { recordStep, startProgress } from '@/infra/math/equation/equation_independence'

const printed = (source: string) => arithmeticLatex(parseArithmetic(source))
const movesOf = (source: string, technique: AlgebraTechnique = 'order') =>
  correctMoves(technique === 'order' ? parseArithmetic(source) : parseExpression(source), technique)
const mistakesOf = (source: string) =>
  ALGEBRA_RULES.order.mistakes(parseArithmetic(source)).map((m) => [m.display, m.reason])

describe('arithmetic lines', () => {
  it('prints × ÷ and only the brackets a line needs', () => {
    expect(printed('3+4*2-5')).toBe('3 + 4 \\times 2 - 5')
    expect(printed('2\\times(3+4)')).toBe('2 \\times \\left(3 + 4\\right)')
    expect(printed('20:(2+3)*2')).toBe('20 \\div \\left(2 + 3\\right) \\times 2')
    expect(printed('10-(3-1)')).toBe('10 - \\left(3 - 1\\right)')
    expect(printed('(2+3)+4')).toBe('2 + 3 + 4')
    expect(printed('2^3+1')).toBe('2^{3} + 1')
    expect(printed('5\\cdot(-3)')).toBe('5 \\times \\left(-3\\right)')
    expect(printed('\\frac12+1')).toBe('\\frac{1}{2} + 1')
    expect(printed('2(3+4)')).toBe('2 \\times \\left(3 + 4\\right)')
  })

  it('takes one operation per step to a single number', () => {
    expect(analyzeAlgebra('3+4*2-5', 'order')).toMatchObject({ ok: true, steps: 3 })
    const analysis = analyzeAlgebra('(6+2)\\times3-4', 'order')
    expect(analysis.ok && lineLatex(analysis.result, 'order')).toBe('20')
    expect(analyzeAlgebra('7', 'order')).toMatchObject({ ok: false })
    expect(analyzeAlgebra('2x+1', 'order')).toMatchObject({
      ok: false,
      error: 'Only numbers here, no x',
    })
    expect(analyzeAlgebra('6:(3-3)', 'order')).toMatchObject({ ok: false })
  })
})

describe('the next operation', () => {
  const displays = (source: string) => movesOf(source).map((m) => m.display)

  it('follows brackets, powers, × ÷, then + − left to right', () => {
    expect(displays('3+4*2-5')).toEqual(['4 \\times 2'])
    expect(displays('(2+3)*4+5*6')).toEqual(['2 + 3'])
    expect(displays('2*3^2')).toEqual(['3^{2}'])
    expect(displays('10-3+2')).toEqual(['10 - 3'])
    expect(displays('(2+3)*(4+1)')).toEqual(['2 + 3', '4 + 1'])
  })

  it('shows the line it leads to, and that line with a blank', () => {
    const [move] = movesOf('3+4*2-5')
    expect(lineLatex(move.result, 'order')).toBe('3 + 8 - 5')
    expect(move.hole?.latex).toBe('3 + \\square - 5')
    expect(move.label).toEqual({ kind: 'evaluate', factor: '4 \\times 2 = 8' })
  })

  it('names which rule an out-of-turn operation breaks', () => {
    expect(mistakesOf('3+4*2-5')).toEqual(
      expect.arrayContaining([
        ['3 + 4', 'orderMultiplyFirst'],
        ['2 - 5', 'orderMultiplyFirst'],
      ]),
    )
    expect(mistakesOf('(2+3)*4+5*6')).toContainEqual(['5 \\times 6', 'orderBrackets'])
    expect(mistakesOf('2*3^2')).toContainEqual(['2 \\times 3', 'orderPowers'])
    expect(mistakesOf('10-3+2')).toContainEqual(['3 + 2', 'orderLeftToRight'])
    expect(mistakesOf('11-5')).toContainEqual(['11 + 5', 'orderOperator'])
  })

  it('offers operations, mixing the right one with wrong ones on every step', () => {
    let line = parseArithmetic('20:(2+3)*2-1')
    for (let step = 0; !isAlgebraDone(line, 'order'); step++) {
      const options = generateAlgebraOptions(line, 'order', `s:${step}`)
      expect(options.some((o) => o.correct)).toBe(true)
      expect(options.some((o) => !o.correct)).toBe(true)
      expect(options.every((o) => !o.display.includes('='))).toBe(true)
      line = correctMoves(line, 'order')[0].result
    }
    expect(lineLatex(line, 'order')).toBe('7')
  })
})

describe('typed answers', () => {
  it('checks the blank by value and the whole line as written', () => {
    const moves = movesOf('3+4*2-5')
    expect(fillsHole('8', moves[0], 'order')).toBe(true)
    expect(fillsHole('7', moves[0], 'order')).toBe(false)
    expect(fillsHole('?', moves[0], 'order')).toBeNull()
    expect(typedMove('3+8-5', moves, 'order')).toBe(moves[0])
    expect(typedMove('3 + 8 − 5', moves, 'order')).toBe(moves[0])
    expect(typedMove('11-5', moves, 'order')).toBeNull()
    expect(typedMove('3+', moves, 'order')).toBe('unreadable')
  })

  it('starts the next line as a hint', () => {
    expect(lineStart(movesOf('3+4*2-5')[0], 'order')).toBe('3 + ')
    expect(lineStart(movesOf('11-5')[0], 'order')).toBe('')
    expect(lineStart(movesOf('3(x-2)', 'expand')[0], 'expand')).toBe('')
  })

  it('blanks the changed part for the other techniques', () => {
    const [opened] = movesOf('3(x-2)+2(x+1)', 'expand')
    expect(opened.hole?.latex).toBe('\\square + 2\\left(x + 1\\right)')
    expect(fillsHole('3x-6', opened, 'expand')).toBe(true)
    const [factored] = movesOf('6x^2+9x', 'factor')
    expect(factored.hole?.latex).toBe('3x\\left(\\square\\right)')
    expect(fillsHole('2x+3', factored, 'factor')).toBe(true)
    const [numerator] = movesOf('(2x+4)/6', 'reduce')
    expect(numerator.hole?.latex).toBe('\\frac{\\square}{6}')
    const moves = movesOf('3(x-2)+2(x+1)', 'expand')
    expect(typedMove('-6+3x+2(x+1)', moves, 'expand')).toBe(moves[0])
  })

  it('caps algebra at three levels', () => {
    const clean = { helpful: true, hinted: false, attempts: 0 }
    const twice = (level: 2 | 3) =>
      recordStep(recordStep(startProgress(level), clean, true, 3).progress, clean, true, 3)
    expect(twice(2).progress.level).toBe(3)
    expect(twice(3).progress.level).toBe(3)
  })
})
