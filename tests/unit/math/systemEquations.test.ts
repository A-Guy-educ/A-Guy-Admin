import { describe, it, expect } from 'vitest'
import { frac } from '@/infra/math/equation/equation_fraction'
import { operationLatex } from '@/infra/math/equation/equation_latex'
import { EquationParseError, parseEquation } from '@/infra/math/equation/equation_parse'
import { analyzeSystem, systemCheck } from '@/infra/math/system/system_analysis'
import { systemMistakes } from '@/infra/math/system/system_mistakes'
import {
  applySystemMove,
  moveLine,
  startSystem,
  systemStage,
  type PairMove,
} from '@/infra/math/system/system_moves'
import { generateSystemOptions, systemLineLatex } from '@/infra/math/system/system_options'
import { correctSystemMoves, isPairMove, systemMoveKey } from '@/infra/math/system/system_solver'
import {
  fillsSystemHole,
  systemHint,
  systemHole,
  typedSystemMove,
} from '@/infra/math/system/system_typed'
import type { SystemMethod, SystemMove, SystemState } from '@/infra/math/system/system_types'
import { readSavedMoves } from '@/infra/math/system/system_saved'
import { pairLatex, systemPairOf } from '@/infra/math/system/system_source'
import { systemAnswerSummary } from '@/infra/math/system/system_summary'

const system = (a: string, b: string) =>
  startSystem([parseEquation(a, 'xy'), parseEquation(b, 'xy')])

const keys = (moves: SystemMove[]) => moves.map(systemMoveKey)

const lineOf = (state: SystemState, move: SystemMove) =>
  systemLineLatex(moveLine(state, move as PairMove)!)

const apply = (state: SystemState, move: SystemMove) => {
  const next = applySystemMove(state, move)
  if (!next) throw new Error(`Move ${systemMoveKey(move)} does not apply`)
  return next
}

/** Take the first correct move until the stage changes. */
function finishStage(state: SystemState, method: SystemMethod): SystemState {
  const stage = systemStage(state)
  let current = state
  for (let i = 0; i < 12 && systemStage(current) === stage; i++) {
    current = apply(current, correctSystemMoves(current, method)[0])
  }
  return current
}

describe('two unknowns in the equation engine', () => {
  it('reads y only where a system asks for it', () => {
    expect(() => parseEquation('y = 2')).toThrow(EquationParseError)
    expect(() => parseEquation('y = 2')).toThrow('use x as the unknown')
    expect(systemLineLatex(parseEquation('2x + Y = 7', 'xy'))).toBe('2x + y = 7')
  })

  it('names the unknown of a one-unknown step', () => {
    expect(operationLatex({ kind: 'add_x', value: frac(-2) }, 'y')).toBe('-2y')
    expect(operationLatex({ kind: 'add_x', value: frac(-2) })).toBe('-2x')
  })
})

describe('substitution', () => {
  const start = system('2x + y = 7', 'x - y = 2')

  it('isolates a letter standing alone, then puts it into the other equation', () => {
    expect(keys(correctSystemMoves(start, 'substitution'))).toEqual([
      'isolate:0:y',
      'isolate:1:x',
      'isolate:1:y',
    ])
    const isolated = apply(start, { kind: 'isolate', index: 0, letter: 'y' })
    expect(systemLineLatex(isolated.pair[0])).toBe('y = -2x + 7')
    const [substitute] = correctSystemMoves(isolated, 'substitution')
    expect(substitute).toEqual({ kind: 'substitute', from: 0 })
    expect(lineOf(isolated, substitute)).toBe('x - \\left(-2x + 7\\right) = 2')

    const single = apply(isolated, substitute)
    expect(systemStage(single)).toBe('single')
    expect(single.single?.letter).toBe('x')
    const back = finishStage(single, 'substitution')
    expect(back.found).toEqual({ x: frac(3) })

    // Back into the isolated equation first.
    const [into] = correctSystemMoves(back, 'substitution')
    expect(lineOf(back, into)).toBe('y = -2 \\cdot 3 + 7')
    const done = finishStage(apply(back, into), 'substitution')
    expect(systemStage(done)).toBe('done')
    expect(done.found).toEqual({ x: frac(3), y: frac(1) })
  })

  it('substitutes straight away when an equation already gives a letter', () => {
    const given = system('y = 2x - 1', '3x + y = 9')
    expect(keys(correctSystemMoves(given, 'substitution'))).toEqual(['substitute:0'])
    expect(lineOf(given, { kind: 'substitute', from: 0 })).toBe('3x + \\left(2x - 1\\right) = 9')
  })

  it('knows x at once when the given letter is a number', () => {
    const given = apply(system('x = 3', '2x + y = 7'), { kind: 'substitute', from: 0 })
    expect(given.found).toEqual({ x: frac(3) })
    expect(finishStage(given, 'substitution').found).toEqual({ x: frac(3), y: frac(1) })
  })
})

describe('elimination', () => {
  const start = system('2x + 3y = 12', '4x - y = 10')

  it('multiplies to match a letter, subtracts, then puts the value back', () => {
    expect(keys(correctSystemMoves(start, 'elimination'))).toEqual(['scale:0:2/1', 'scale:1:3/1'])
    const scaled = apply(start, { kind: 'scale', index: 0, value: frac(2) })
    expect(systemLineLatex(scaled.pair[0])).toBe('4x + 6y = 24')
    expect(keys(correctSystemMoves(scaled, 'elimination'))).toEqual([
      'combine:0:-1',
      'combine:1:-1',
    ])
    expect(lineOf(scaled, { kind: 'combine', first: 0, sign: -1 })).toBe('7y = 14')

    const single = apply(scaled, { kind: 'combine', first: 0, sign: -1 })
    expect(single.single?.letter).toBe('y')
    const back = finishStage(single, 'elimination')
    expect(back.found).toEqual({ y: frac(2) })
    // Back into the equations as written, not the multiplied one.
    expect(correctSystemMoves(back, 'elimination').map((m) => lineOf(back, m))).toEqual([
      '2x + 3 \\cdot 2 = 12',
      '4x - 2 = 10',
    ])
    const done = finishStage(apply(back, { kind: 'back', into: 0 }), 'elimination')
    expect(done.found).toEqual({ x: frac(3), y: frac(2) })
  })

  it('adds when the coefficients are opposite, and clears fractions first', () => {
    expect(keys(correctSystemMoves(system('x + y = 5', 'x - y = 1'), 'elimination'))).toContain(
      'combine:0:1',
    )
    expect(
      keys(
        correctSystemMoves(system('\\frac{x}{2} + \\frac{y}{3} = 2', 'x + y = 5'), 'elimination'),
      ),
    ).toEqual(['scale:0:6/1'])
  })

  it('needs both multiplications when neither coefficient divides the other', () => {
    const both = system('2x + 3y = 12', '3x + 2y = 13')
    expect(keys(correctSystemMoves(both, 'elimination'))).toHaveLength(4)
    // After the first, only the rest of that plan is correct.
    const next = apply(both, { kind: 'scale', index: 0, value: frac(3) })
    expect(keys(correctSystemMoves(next, 'elimination'))).toEqual(['scale:1:2/1'])
  })
})

describe('mistakes and options', () => {
  const reasons = (state: SystemState, method: SystemMethod) =>
    systemMistakes(state, method).map((m) => [systemLineLatex(m.line), m.reason])

  it('offers the typical wrong lines', () => {
    const start = system('2x + y = 7', 'x - y = 2')
    expect(reasons(start, 'substitution')).toContainEqual(['y = 2x + 7', 'sign'])

    const isolated = apply(start, { kind: 'isolate', index: 0, letter: 'y' })
    expect(reasons(isolated, 'substitution')).toEqual(
      expect.arrayContaining([
        ['x + 2x + 7 = 2', 'brackets'],
        ['-2x + 7 = -2x + 7', 'sameEquation'],
      ]),
    )

    const elimination = system('2x + 3y = 12', '4x - y = 10')
    expect(reasons(elimination, 'elimination')).toEqual(
      expect.arrayContaining([
        ['4x + 6y = 12', 'bothSides'],
        ['4x + 3y = 24', 'everyTerm'],
      ]),
    )
    const scaled = apply(elimination, { kind: 'scale', index: 0, value: frac(2) })
    expect(reasons(scaled, 'elimination')).toEqual(
      expect.arrayContaining([
        ['8x + 5y = 34', 'combineSign'],
        ['5y = 14', 'sign'],
      ]),
    )
  })

  it('puts a value in place of the wrong letter', () => {
    const back = finishStage(
      apply(apply(system('2x + y = 7', 'x - y = 2'), { kind: 'isolate', index: 0, letter: 'y' }), {
        kind: 'substitute',
        from: 0,
      }),
      'substitution',
    )
    expect(reasons(back, 'substitution')).toContainEqual(['3 = -2x + 7', 'wrongLetter'])
  })

  it('shows at least one right and one wrong line', () => {
    const start = system('2x + 3y = 12', '4x - y = 10')
    for (const seed of ['a', 'b', 'c']) {
      const options = generateSystemOptions(start, 'elimination', seed)
      expect(options.some((o) => o.correct)).toBe(true)
      expect(options.some((o) => !o.correct)).toBe(true)
      expect(new Set(options.map((o) => o.key)).size).toBe(options.length)
    }
  })
})

describe('typing and hints', () => {
  const start = system('2x + y = 7', 'x - y = 2')
  const isolated = apply(start, { kind: 'isolate', index: 0, letter: 'y' })

  it('accepts the typed next line by value', () => {
    expect(typedSystemMove('y = 7 - 2x', start, 'substitution')).toEqual({
      kind: 'isolate',
      index: 0,
      letter: 'y',
    })
    expect(typedSystemMove('y = 2x + 7', start, 'substitution')).toBeNull()
    expect(typedSystemMove('y = (', start, 'substitution')).toBe('unreadable')
    expect(typedSystemMove('x + 2x - 7 = 2', isolated, 'substitution')).toEqual({
      kind: 'substitute',
      from: 0,
    })
  })

  it('leaves a blank where the move works', () => {
    const isolate = systemHole(start, { kind: 'isolate', index: 0, letter: 'y' })!
    expect(isolate.latex).toBe('y = \\square')
    expect(fillsSystemHole('7 - 2x', isolate)).toBe(true)
    expect(fillsSystemHole('2x + 7', isolate)).toBe(false)

    const substitute = systemHole(isolated, { kind: 'substitute', from: 0 })!
    expect(substitute.latex).toBe('x - \\left(\\square\\right) = 2')
    expect(fillsSystemHole('-2x+7', substitute)).toBe(true)
  })

  it('hints the next move, then the equation engine’s hint', () => {
    expect(systemHint(start, 'substitution')).toEqual({
      kind: 'move',
      move: { kind: 'isolate', index: 0, letter: 'y' },
    })
    const single = apply(isolated, { kind: 'substitute', from: 0 })
    expect(systemHint(single, 'substitution')).toEqual({ kind: 'equation', hint: 'brackets' })
    expect(correctSystemMoves(single, 'substitution').every((m) => !isPairMove(m))).toBe(true)
  })
})

describe('authoring checks', () => {
  const analysis = (a: string, b: string, method: SystemMethod | null = null) =>
    analyzeSystem([a, b], method)

  it('solves a good system by both methods', () => {
    const result = analysis('2x + 3y = 12', '4x - y = 10')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.solution).toEqual({ x: frac(3), y: frac(2) })
    expect(result.steps.substitution).toBeLessThan(Infinity)
    expect(result.steps.elimination).toBeLessThan(Infinity)
  })

  it('explains what is wrong', () => {
    const error = (a: string, b: string) => {
      const result = analysis(a, b)
      return result.ok ? null : result.error
    }
    expect(error('x + y = 2', 'x + y = 5')).toBe('The lines are parallel: there is no solution')
    expect(error('x + y = 2', '2x + 2y = 4')).toMatch(/same line/)
    expect(error('x^2 + y = 2', 'x - y = 1')).toMatch(/^Equation 1: only x and y/)
    expect(error('x + y = 2', '3 = 3')).toBe('Equation 2 needs x or y')
    expect(error('x + z = 2', 'x - y = 1')).toMatch(/^Equation 1: Unexpected "z"/)
    expect(error('x = 3', 'y = 1')).toBe('Already solved, nothing to do')
  })

  it('checks x and y in both equations', () => {
    const start = system('2x + y = 7', 'x - y = 2')
    const lines = systemCheck(start.original, { x: frac(3), y: frac(1) })!
    expect(lines.map((l) => l.holds)).toEqual([true, true])
    expect(lines[0].substituted.left).toBe('2 \\cdot \\left(3\\right) + \\left(1\\right)')
    expect(lines[0].evaluated).toEqual({ left: '7', right: '7' })
  })
})

describe('system blocks', () => {
  it('prints the pair under one brace, numbered', () => {
    const pair = systemPairOf({ source: '2x + y = 7', secondSource: 'x - y = 2' })!
    expect(pairLatex(pair)).toBe(
      String.raw`\begin{cases} 2x + y = 7 & (1) \\ x - y = 2 & (2) \end{cases}`,
    )
    expect(systemPairOf({ source: '2x + y = 7' })).toBeNull()
  })

  it('reads saved moves up to the first unreadable one', () => {
    expect(
      readSavedMoves([
        { kind: 'scale', index: 0, value: { n: 2, d: 1 } },
        { kind: 'scale', index: 0, value: 2 },
        { kind: 'back', into: 1 },
      ]),
    ).toEqual([{ kind: 'scale', index: 0, value: { n: 2, d: 1 } }])
    expect(readSavedMoves('nope')).toEqual([])
  })

  it('sums up the student’s lines for the tutor', () => {
    const start = system('2x + y = 7', 'x - y = 2')
    const moves: SystemMove[] = [
      { kind: 'isolate', index: 0, letter: 'y' },
      { kind: 'substitute', from: 0 },
    ]
    expect(systemAnswerSummary(start, 'substitution', moves)).toBe(
      String.raw`substitution, 2 moves: y = -2x + 7; x - \left(-2x + 7\right) = 2`,
    )
  })
})
