/**
 * Data model of the equation engine. Expressions keep the structure the author
 * typed (parentheses, fractions, roots) so each step can rewrite one part and
 * leave the rest as written.
 */
import type { Fraction } from './equation_fraction'

export type Expr =
  | { type: 'num'; value: Fraction }
  | { type: 'var' } // The unknown, always x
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

export type Side = keyof Equation

/**
 * One student move, stored in the answer so attempts can be replayed.
 * Both-sides moves carry a value; rewrites (`collect`) change how a side is
 * written without touching the other side.
 */
export type EquationOperation =
  | { kind: 'add_number'; value: Fraction }
  | { kind: 'add_x'; value: Fraction }
  | { kind: 'multiply'; value: Fraction }
  | { kind: 'divide'; value: Fraction }
  | { kind: 'collect' }

/** Why an option did not help, used to pick the note shown to the student. */
export type UnhelpfulReason = 'variable' | 'number' | 'divide' | 'clear'

export const num = (value: Fraction): Expr => ({ type: 'num', value })
export const X: Expr = { type: 'var' }
