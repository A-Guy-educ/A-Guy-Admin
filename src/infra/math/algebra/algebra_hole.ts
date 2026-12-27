/**
 * The blank shown at the "complete" level: the next line with □ where the
 * move's work goes, and what belongs there. A rule builds the line once with
 * a stand-in number, which is then printed as □.
 */
import { frac } from '@/infra/math/equation/equation_fraction'
import type { Monomial } from '@/infra/math/equation/equation_terms'
import { num, type Expr } from '@/infra/math/equation/equation_types'

const STAND_IN = 123456789

/** Put this where the blank goes, then print the line and pass it to `hole`. */
export const HOLE: Expr = num(frac(STAND_IN))
export const HOLE_MONO: Monomial = { coef: frac(STAND_IN), power: 0 }

export interface Hole {
  /** The next line as LaTeX, with \square where the student writes. */
  latex: string
  /** What belongs in the blank. */
  filler: Expr
}

/** Every stand-in becomes □ (a letter written twice gets two blanks with the same filler). */
export const hole = (latexWithStandIn: string, filler: Expr): Hole => ({
  latex: latexWithStandIn.split(String(STAND_IN)).join('\\square'),
  filler,
})

/** The whole line is the blank: the student writes it all. */
export const wholeLine = (result: Expr): Hole => ({ latex: '\\square', filler: result })
