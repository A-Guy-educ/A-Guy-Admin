/**
 * A number line question: ticks from min to max every step, kept as exact
 * fractions. The student fills in the boxes under some ticks and places
 * numbers on the line. A placed number is right on its own tick, or anywhere
 * strictly between the two ticks around it (1/3 between 0 and 1/2).
 */
import type { NumberFormat, NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import { plainNumber } from '@/infra/math/blanks/blanks_match'
import {
  add,
  div,
  frac,
  fractionLatex,
  fractionsEqual,
  isInteger,
  mul,
  sub,
  type Fraction,
} from '@/infra/math/equation/equation_fraction'

/** An axis question the student answers on a number line. */
export interface NumberLineAnswer {
  kind: 'numberLine'
  /** Ticks drawn as boxes the student fills in, by value ("3/4"). */
  blanks: string[]
  /** Numbers the student places on the line, as typed ("1/3"). */
  marks: string[]
}

export const MAX_TICKS = 41

export const toNumber = (value: Fraction) => value.n / value.d

/** "3/4", "-2": one spelling per value, for keys and saved data. */
export const valueKey = (value: Fraction) =>
  value.d === 1 ? `${value.n}` : `${value.n}/${value.d}`

export const readNumber = (text: string): Fraction | null => plainNumber(text)

/** The value key of a typed number ("2/8" → "1/4"), or null when it is not a number. */
export function keyOf(text: string): string | null {
  const value = readNumber(text)
  return value ? valueKey(value) : null
}

export type LineTicks =
  | { ok: true; min: Fraction; max: Fraction; step: Fraction; ticks: Fraction[] }
  | { ok: false; error: string }

/** The line's ticks, or why the author's numbers do not make a line. */
export function lineTicks(spec: Pick<NumberLineSpecV1, 'min' | 'max' | 'step'>): LineTicks {
  const [min, max, step] = [spec.min, spec.max, spec.step].map(readNumber)
  if (!min || !max || !step) return { ok: false, error: 'Type the start, end and step as numbers' }
  if (step.n <= 0) return { ok: false, error: 'The step must be above 0' }
  if (toNumber(max) <= toNumber(min)) return { ok: false, error: 'The end must be after the start' }
  const count = div(sub(max, min), step)
  if (!isInteger(count)) {
    return { ok: false, error: 'The steps must reach the end exactly' }
  }
  if (count.n + 1 > MAX_TICKS) return { ok: false, error: `At most ${MAX_TICKS} ticks` }
  const ticks = Array.from({ length: count.n + 1 }, (_, i) => add(min, mul(step, frac(i))))
  return { ok: true, min, max, step, ticks }
}

/** Whether a value has a finite decimal (its denominator is built of 2s and 5s). */
function finiteDecimal(value: Fraction): boolean {
  let d = value.d
  for (const p of [2, 5]) while (d % p === 0) d /= p
  return d === 1
}

function decimalText(value: Fraction): string {
  return String(Number(toNumber(value).toFixed(8)))
}

/** A tick's number as LaTeX, written the author's way. */
export function numberLatex(value: Fraction, format: NumberFormat = 'fraction'): string {
  if (format === 'decimal' && finiteDecimal(value)) return decimalText(value)
  if (format === 'mixed' && !isInteger(value) && Math.abs(value.n) > value.d) {
    const whole = Math.trunc(value.n / value.d)
    const rest = Math.abs(value.n) - Math.abs(whole) * value.d
    return `${whole}\\frac{${rest}}{${value.d}}`
  }
  return fractionLatex(value)
}

/** The boxes' ticks, in order along the line. */
export function blankTicks(answer: Pick<NumberLineAnswer, 'blanks'>): Fraction[] {
  return answer.blanks
    .map(readNumber)
    .filter((value): value is Fraction => !!value)
    .sort((a, b) => toNumber(a) - toNumber(b))
}

/** The numbers to place, in the author's order. */
export const markTargets = (answer: Pick<NumberLineAnswer, 'marks'>): Array<Fraction | null> =>
  answer.marks.map(readNumber)

/** A typed box is right when it has the tick's value (1/2 = 0.5 = 2/4). */
export function checkBox(typed: string, tick: Fraction): boolean {
  const value = typed.trim() ? readNumber(typed) : null
  return !!value && fractionsEqual(value, tick)
}

const EPSILON = 1e-9

/** Right on the target's own tick, or strictly between the ticks around it. */
export function checkMark(placed: number, target: Fraction, ticks: Fraction[]): boolean {
  const goal = toNumber(target)
  const onTick = ticks.find((tick) => Math.abs(toNumber(tick) - goal) < EPSILON)
  if (onTick) return Math.abs(placed - goal) < EPSILON
  const below = ticks.filter((tick) => toNumber(tick) < goal).at(-1)
  const above = ticks.find((tick) => toNumber(tick) > goal)
  if (!below || !above) return false
  return placed > toNumber(below) + EPSILON && placed < toNumber(above) - EPSILON
}

/**
 * Where a press lands: on the nearest tick when within `magnet` (in line
 * units), otherwise where it is, kept inside the line.
 */
export function placeOnLine(value: number, ticks: Fraction[], magnet: number): number {
  const first = toNumber(ticks[0])
  const last = toNumber(ticks[ticks.length - 1])
  const clamped = Math.min(last, Math.max(first, value))
  const nearest = ticks
    .map(toNumber)
    .reduce((best, tick) => (Math.abs(tick - clamped) < Math.abs(best - clamped) ? tick : best))
  return Math.abs(nearest - clamped) <= magnet ? nearest : Number(clamped.toFixed(4))
}

/** Why the line or its question cannot be used, or null when it can. */
export function numberLineProblem(
  spec: NumberLineSpecV1,
  answer?: Pick<NumberLineAnswer, 'blanks' | 'marks'>,
): string | null {
  const line = lineTicks(spec)
  if (!line.ok) return line.error
  const isTick = (text: string) => {
    const value = readNumber(text)
    return !!value && line.ticks.some((tick) => fractionsEqual(tick, value))
  }
  if (spec.format === 'decimal' && !line.ticks.every(finiteDecimal)) {
    return 'These ticks have no exact decimal; write them as fractions'
  }
  const notTick = spec.hidden?.find((text) => !isTick(text))
  if (notTick) return `${notTick} is not a tick of this line`
  if (!answer) return null
  if (!answer.blanks.length && !answer.marks.length) {
    return 'Add a box to fill in or a number to place'
  }
  const badBox = answer.blanks.find((text) => !isTick(text))
  if (badBox) return `The box at ${badBox} is not on a tick`
  if (
    new Set(answer.blanks.map((text) => valueKey(readNumber(text)!))).size < answer.blanks.length
  ) {
    return 'Two boxes are on the same tick'
  }
  const seen: Fraction[] = []
  for (const text of answer.marks) {
    const value = readNumber(text)
    if (!value) return `Type the number to place as a number, not "${text}"`
    if (toNumber(value) < toNumber(line.min) || toNumber(value) > toNumber(line.max)) {
      return `${text} is not on the line`
    }
    if (seen.some((other) => fractionsEqual(other, value))) return `${text} is placed twice`
    seen.push(value)
  }
  return null
}

/** Where a number belongs: `on its tick`, or `between 1/4 and 1/2`. */
function markSpot(target: Fraction, ticks: Fraction[]): string {
  const goal = toNumber(target)
  if (ticks.some((tick) => Math.abs(toNumber(tick) - goal) < EPSILON)) return 'on its tick'
  const below = ticks.filter((tick) => toNumber(tick) < goal).at(-1)
  const above = ticks.find((tick) => toNumber(tick) > goal)
  return below && above ? `between ${valueKey(below)} and ${valueKey(above)}` : 'off the line'
}

/** The line and its answers, for writing hints and solutions. */
export function numberLineAnswerKey(spec: NumberLineSpecV1, answer: NumberLineAnswer): string {
  const line = lineTicks(spec)
  if (!line.ok) return line.error
  const parts = [`Number line from ${spec.min} to ${spec.max}, a tick every ${spec.step}.`]
  const boxes = blankTicks(answer).map(valueKey)
  if (boxes.length) parts.push(`The student fills in the boxes under ${boxes.join(', ')}.`)
  const marks = answer.marks.flatMap((text) => {
    const value = readNumber(text)
    return value ? [`${text} (${markSpot(value, line.ticks)})`] : []
  })
  if (marks.length) parts.push(`The student places ${marks.join(', ')}.`)
  return parts.join(' ')
}
