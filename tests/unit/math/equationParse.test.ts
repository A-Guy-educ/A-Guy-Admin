import { describe, it, expect } from 'vitest'
import { EquationParseError, parseEquation } from '@/infra/math/equation/equation_parse'
import { equationLatex } from '@/infra/math/equation/equation_latex'

const latexOf = (source: string) => {
  const { left, right } = equationLatex(parseEquation(source))
  return `${left} = ${right}`
}

describe('parseEquation', () => {
  it('reads plain typing', () => {
    expect(latexOf('2x+3=x+8')).toBe('2x + 3 = x + 8')
    expect(latexOf('x/2 - 1 = 4')).toBe('\\frac{x}{2} - 1 = 4')
    expect(latexOf('-x + 0.5 = 3*x')).toBe('-x + \\frac{1}{2} = 3x')
    expect(latexOf('3(x-2) = 2x + 1')).toBe('3\\left(x - 2\\right) = 2x + 1')
    expect(latexOf('sqrt(x) = 4')).toBe('\\sqrt{x} = 4')
    expect(latexOf('x^2 − 4 = 0')).toBe('x^{2} - 4 = 0')
  })

  it('reads MathLive LaTeX', () => {
    expect(latexOf('\\frac{x}{2}+1=4')).toBe('\\frac{x}{2} + 1 = 4')
    expect(latexOf('\\frac12x=3')).toBe('\\frac{1}{2}x = 3')
    expect(latexOf('3\\left(x-2\\right)=2x+1')).toBe('3\\left(x - 2\\right) = 2x + 1')
    expect(latexOf('3\\mleft(x-2\\mright)=2x+1')).toBe('3\\left(x - 2\\right) = 2x + 1')
    expect(latexOf('2\\cdot3x=\\sqrt{16}')).toBe('2 \\cdot 3x = \\sqrt{16}')
  })

  it('explains bad input', () => {
    const bad = ['2x + 3', 'x = 1 = 2', '2y = 4', '(x + 1 = 2', '= 4', '\\placeholder{}=2']
    for (const source of bad) expect(() => parseEquation(source)).toThrow(EquationParseError)
  })
})
