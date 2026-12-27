/**
 * Data model of the equation engine. Expressions keep the structure the author
 * typed (parentheses, fractions, roots) so each step can rewrite one part and
 * leave the rest as written.
 */
import type { Fraction } from './equation_fraction'

/** The letters of the unknowns: x, and y for systems of two equations. */
export type Letter = 'x' | 'y'

export type Expr =
  | { type: 'num'; value: Fraction }
  // The unknown. Only systems mark y; with one unknown it is unmarked, whatever
  // its letter, and printed with the letter asked for.
  | { type: 'var'; letter?: 'y' }
  | { type: 'sum'; terms: Expr[] } // a − b is stored as sum [a, neg b]
  | { type: 'neg'; arg: Expr }
  | { type: 'product'; factors: Expr[] }
  | { type: 'quotient'; num: Expr; den: Expr }
  | { type: 'power'; base: Expr; exponent: Expr }
  | { type: 'sqrt'; arg: Expr }

export interface Equation {
  left: Expr
  right: Expr
}

/**
 * The current line: one equation, or after a split (each factor = 0, square
 * root) several joined by "or". They are solved one at a time, in order.
 */
export type EquationState = Equation[]

export type Side = keyof Equation

/**
 * One student move, stored in the answer so attempts can be replayed.
 * Both-sides moves carry a value; rewrites (`collect`, `expand`, `factor`)
 * change how each side is written without changing what it is worth; splits
 * (`zero_product`, `sqrt`) turn one equation into alternatives.
 */
export type EquationOperation =
  | { kind: 'add_number'; value: Fraction }
  | { kind: 'add_x'; value: Fraction }
  | { kind: 'add_x2'; value: Fraction }
  | { kind: 'multiply'; value: Fraction }
  | { kind: 'divide'; value: Fraction }
  | { kind: 'collect' }
  | { kind: 'expand' }
  | { kind: 'factor' }
  | { kind: 'zero_product' }
  | { kind: 'sqrt' }

/** Why an option did not help, used to pick the note shown to the student. */
export type UnhelpfulReason = 'variable' | 'number' | 'divide' | 'clear' | 'brackets' | 'fraction'

export const num = (value: Fraction): Expr => ({ type: 'num', value })
export const X: Expr = { type: 'var' }
export const Y: Expr = { type: 'var', letter: 'y' }

/** Which letters typed math may use: the one unknown (read as the engine's x), or x and y. */
export type Unknowns = Letter | 'xy'
