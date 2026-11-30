/**
 * Pick the option buttons for the current line: at least one helpful and at
 * least one unhelpful move, the rest drawn at random from both, shuffled.
 */
import { frac, fractionsEqual, isOne, isZero } from './equation_fraction'
import { applyOperation } from './equation_apply'
import { mistakeOperations, proposeOperations } from './equation_rules'
import { isHelpful } from './equation_solver'
import type { Equation, EquationOperation } from './equation_types'

export const EQUATION_OPTION_COUNT = 3

const GENERIC_MISTAKES: EquationOperation[] = [
  ...[1, 2, 3, 4, 5].flatMap((n): EquationOperation[] => [
    { kind: 'add_number', value: frac(n) },
    { kind: 'add_number', value: frac(-n) },
  ]),
  ...[1, 2].flatMap((n): EquationOperation[] => [
    { kind: 'add_x', value: frac(n) },
    { kind: 'add_x', value: frac(-n) },
  ]),
]

export function sameOperation(x: EquationOperation, y: EquationOperation): boolean {
  if (x.kind !== y.kind) return false
  return x.kind === 'collect' || fractionsEqual(x.value, (y as typeof x).value)
}

const isIdentity = (op: EquationOperation) =>
  op.kind !== 'collect' &&
  (isZero(op.value) || ((op.kind === 'multiply' || op.kind === 'divide') && isOne(op.value)))

function uniqueValid(eq: Equation, ops: EquationOperation[]): EquationOperation[] {
  return ops.reduce<EquationOperation[]>((acc, op) => {
    if (isIdentity(op) || acc.some((o) => sameOperation(o, op))) return acc
    return applyOperation(eq, op) ? [...acc, op] : acc
  }, [])
}

/** Deterministic PRNG so server and client render the same options. */
export function seededRandom(seed: string): () => number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  return items
    .map((item) => ({ item, key: random() }))
    .sort((x, y) => x.key - y.key)
    .map(({ item }) => item)
}

export function generateOptions(
  eq: Equation,
  seed: string,
  count = EQUATION_OPTION_COUNT,
): EquationOperation[] {
  const random = seededRandom(seed)
  const helpful = shuffle(uniqueValid(eq, proposeOperations(eq)), random).filter((op) =>
    isHelpful(eq, op),
  )
  // Plausible mistakes first, generic ones as filler.
  const unhelpful = uniqueValid(eq, [
    ...shuffle(mistakeOperations(eq), random),
    ...shuffle(GENERIC_MISTAKES, random),
  ]).filter((op) => !helpful.some((h) => sameOperation(h, op)) && !isHelpful(eq, op))

  const [firstHelpful, ...restHelpful] = helpful
  const [firstUnhelpful, ...restUnhelpful] = unhelpful
  const extra = shuffle([...restHelpful, ...restUnhelpful.slice(0, count)], random)
  const picked = [firstHelpful, firstUnhelpful, ...extra.slice(0, count - 2)]
  return shuffle(picked.filter(Boolean), random)
}
