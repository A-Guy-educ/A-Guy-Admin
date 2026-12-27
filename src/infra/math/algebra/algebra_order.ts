/**
 * Order of operations: compute one operation at a time — brackets first, then
 * powers, then × and ÷, then + and −, left to right within a level. Finished
 * when a single number is left.
 */
import { fractionLatex, type Fraction } from '@/infra/math/equation/equation_fraction'
import { num, type Expr } from '@/infra/math/equation/equation_types'
import {
  arithmeticLatex,
  compute,
  countOperations,
  flatten,
  needsBrackets,
  numberOf,
  operation,
  operationOf,
  parseTokens,
  type ArithOp,
  type ArithToken,
} from './arithmetic'
import { HOLE, hole } from './algebra_hole'
import type { AlgebraMistake, AlgebraMove, AlgebraRule, MistakeReason } from './algebra_types'

type Path = Array<'left' | 'right'>

/** An operation whose two operands are already numbers. */
interface Ready {
  path: Path
  op: ArithOp
  a: Fraction
  b: Fraction
  /** Inside brackets, which come first. */
  bracketed: boolean
}

function readyOperations(e: Expr, bracketed = false, path: Path = []): Ready[] {
  const o = operationOf(e)
  if (!o) return []
  const [a, b] = [numberOf(o.left), numberOf(o.right)]
  if (a && b) return [{ path, op: o.op, a, b, bracketed }]
  return [
    ...readyOperations(o.left, bracketed || needsBrackets(o.left, o.op, 'left'), [...path, 'left']),
    ...readyOperations(o.right, bracketed || needsBrackets(o.right, o.op, 'right'), [
      ...path,
      'right',
    ]),
  ]
}

/** 0 brackets, 1 powers, 2 × ÷, 3 + −: lower goes first. */
const priority = (r: { op: ArithOp; bracketed: boolean }) =>
  r.bracketed ? 0 : r.op === '^' ? 1 : r.op === '*' || r.op === '/' ? 2 : 3

/** Which rule decides the next operation (0 brackets … 3 + −), or null when done. */
export function orderPriorityNow(e: Expr): 0 | 1 | 2 | 3 | null {
  const [first] = allowedOperations(e)
  return first ? (priority(first) as 0 | 1 | 2 | 3) : null
}

/** The operations that may be done now: ready, computable, of the first priority. */
function allowedOperations(e: Expr): Ready[] {
  const ready = readyOperations(e).filter((r) => compute(r.op, r.a, r.b))
  const first = Math.min(...ready.map(priority))
  return ready.filter((r) => priority(r) === first)
}

function replaceAt(e: Expr, path: Path, value: Expr): Expr {
  const o = operationOf(e)
  if (!path.length || !o) return value
  const [step, ...rest] = path
  return step === 'left'
    ? operation(o.op, replaceAt(o.left, rest, value), o.right)
    : operation(o.op, o.left, replaceAt(o.right, rest, value))
}

const operationLatex = (op: ArithOp, a: Fraction, b: Fraction) =>
  arithmeticLatex(operation(op, num(a), num(b)))

/** The tokens after doing a ⊕ b at position i, with brackets around a lone number dropped. */
function computeAt(tokens: ArithToken[], i: number, value: Fraction): ArithToken[] {
  let next: ArithToken[] = [...tokens.slice(0, i), { t: 'num', value }, ...tokens.slice(i + 3)]
  let at = i
  while (next[at - 1]?.t === 'open' && next[at + 1]?.t === 'close') {
    next = [...next.slice(0, at - 1), next[at], ...next.slice(at + 2)]
    at -= 1
  }
  return next
}

/** Doing a pair of neighbours out of turn: 3 + 4 × 2 → 7 × 2. */
function outOfTurn(e: Expr, first: number): AlgebraMistake[] {
  const tokens = flatten(e)
  return tokens.flatMap((token, i): AlgebraMistake[] => {
    const [sign, next] = [tokens[i + 1], tokens[i + 2]]
    if (token.t !== 'num' || sign?.t !== 'op' || next?.t !== 'num') return []
    const value = compute(sign.op, token.value, next.value)
    if (!value) return []
    const depth = tokens
      .slice(0, i)
      .reduce((d, t) => d + (t.t === 'open' ? 1 : t.t === 'close' ? -1 : 0), 0)
    const reason: MistakeReason =
      first === 0 && depth === 0
        ? 'orderBrackets'
        : first === 1 && sign.op !== '^'
          ? 'orderPowers'
          : first === 2 && (sign.op === '+' || sign.op === '-')
            ? 'orderMultiplyFirst'
            : 'orderLeftToRight'
    return [
      {
        result: parseTokens(computeAt(tokens, i, value)),
        reason,
        display: operationLatex(sign.op, token.value, next.value),
      },
    ]
  })
}

/** Misreading the sign of the operation to do now: 11 − 5 read as 11 + 5. */
function misread(e: Expr, r: Ready): AlgebraMistake[] {
  return (['+', '-', '*', '/'] as const)
    .filter((op) => op !== r.op)
    .flatMap((op): AlgebraMistake[] => {
      const value = compute(op, r.a, r.b)
      return value
        ? [
            {
              result: replaceAt(e, r.path, num(value)),
              reason: 'orderOperator',
              display: operationLatex(op, r.a, r.b),
            },
          ]
        : []
    })
}

export const orderRule: AlgebraRule = {
  moves: (e) =>
    allowedOperations(e).map((r): AlgebraMove => {
      const value = compute(r.op, r.a, r.b) ?? r.a
      const shown = operationLatex(r.op, r.a, r.b)
      return {
        result: replaceAt(e, r.path, num(value)),
        label: { kind: 'evaluate', factor: `${shown} = ${fractionLatex(value)}` },
        display: shown,
        hole: hole(arithmeticLatex(replaceAt(e, r.path, HOLE)), num(value)),
      }
    }),

  mistakes(e) {
    const allowed = allowedOperations(e)
    if (!allowed.length) return []
    return [...outOfTurn(e, priority(allowed[0])), ...misread(e, allowed[0])]
  },

  isDone: (e) => !operationOf(e),

  steps: (e) => countOperations(e),

  check(e) {
    const operations = countOperations(e)
    if (!operations) return 'Type an exercise with at least one operation, like 3 + 4 × 2'
    if (operations > 12) return 'Keep it to 12 operations or fewer'
    return null
  },
}
