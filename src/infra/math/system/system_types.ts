/**
 * Data model of a system of two linear equations in x and y. The student
 * reduces the pair to one equation in one unknown (by substitution or by
 * elimination), solves it with the equation engine, then puts the value back
 * into an equation of the pair to find the other unknown.
 */
import type { Fraction } from '@/infra/math/equation/equation_fraction'
import type {
  Equation,
  EquationOperation,
  EquationState,
  Letter,
} from '@/infra/math/equation/equation_types'

export type SystemMethod = 'substitution' | 'elimination'

export const SYSTEM_METHODS = ['substitution', 'elimination'] as const

/** Author- and AI-facing names. */
export const SYSTEM_METHOD_NAMES: Record<SystemMethod, string> = {
  substitution: 'Substitution',
  elimination: 'Elimination',
}

export type Pair = readonly [Equation, Equation]

/** Which equation of the pair: 0 is the first. */
export type PairIndex = 0 | 1

export const PAIR_INDICES: readonly PairIndex[] = [0, 1]
export const LETTERS: readonly Letter[] = ['x', 'y']

/** One student move, stored in the answer so attempts can be replayed. */
export type SystemMove =
  /** Rewrite equation `index` as letter = … */
  | { kind: 'isolate'; index: PairIndex; letter: Letter }
  /** Put the expression of equation `from` (letter = …) in place of the letter in the other one. */
  | { kind: 'substitute'; from: PairIndex }
  /** Multiply both sides of equation `index` by a number. */
  | { kind: 'scale'; index: PairIndex; value: Fraction }
  /** Equation `first` plus (1) or minus (−1) the other one. */
  | { kind: 'combine'; first: PairIndex; sign: 1 | -1 }
  /** Put the value found into equation `into`, to find the other unknown. */
  | { kind: 'back'; into: PairIndex }
  /** A move on the one-unknown equation, as in the equation block. */
  | { kind: 'step'; op: EquationOperation }

/** The one-unknown equation; its unknown is the engine's unmarked x, printed as `letter`. */
export interface SingleEquation {
  letter: Letter
  state: EquationState
}

export interface SystemState {
  /** The equations as the author wrote them. */
  original: Pair
  /** The pair as it stands now, after isolating or multiplying. */
  pair: Pair
  /** The latest one-unknown equation, being solved or (once its letter is found) solved. */
  single: SingleEquation | null
  /** The values found so far. */
  found: Partial<Record<Letter, Fraction>>
}

/**
 * Where the solution stands: reducing the pair, solving one unknown, putting
 * the value back, or done.
 */
export type SystemStage = 'reduce' | 'single' | 'back' | 'done'

/** Why a wrong line is wrong, used to pick the note shown to the student. */
export type SystemMistakeReason =
  /** A term moved, or an equation subtracted, with the wrong sign. */
  | 'sign'
  /** Isolating: the other terms not divided by the letter's coefficient. */
  | 'divide'
  /** The expression put in without brackets, so only its first term was multiplied. */
  | 'brackets'
  /** The expression put back into the equation it came from. */
  | 'sameEquation'
  /** Only one side multiplied. */
  | 'bothSides'
  /** Only one term multiplied. */
  | 'everyTerm'
  /** Added where subtracting cancels a letter, or the other way round. */
  | 'combineSign'
  /** Combined before the coefficients of a letter match. */
  | 'match'
  /** The value put in place of the other letter. */
  | 'wrongLetter'
