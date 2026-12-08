/**
 * Marking points on a coordinate plane: the author's target points, where a
 * tap lands on the snap grid, and which of the student's points are right.
 */

/** A point the student must mark. A named point must go to its own spot. */
export interface MarkPoint {
  x: number
  y: number
  label?: string
}

export interface PlanePoint {
  x: number
  y: number
}

export interface PlaneBounds {
  xMin: number
  xMax: number
  yMin: number
  yMax: number
}

/** An axis question the student answers by marking points on the board. */
export interface MarkPointsAnswer {
  kind: 'points'
  points: MarkPoint[]
  /** The grid step taps snap to; whole numbers when absent. */
  snap?: number
}

export const MAX_MARK_POINTS = 6
export const SNAP_STEPS = [1, 0.5] as const
const EPSILON = 1e-9

export const snapOf = (answer: { snap?: number }): number => answer.snap ?? 1

/** The nearest multiple of `step`, without float noise (0.1 + 0.2 snaps to 0.3). */
export function snapValue(value: number, step: number): number {
  return Number((Math.round(value / step) * step).toFixed(6))
}

export const snapPoint = (point: PlanePoint, step: number): PlanePoint => ({
  x: snapValue(point.x, step),
  y: snapValue(point.y, step),
})

export const samePoint = (a: PlanePoint, b: PlanePoint): boolean =>
  Math.abs(a.x - b.x) < EPSILON && Math.abs(a.y - b.y) < EPSILON

export const insideBounds = (point: PlanePoint, bounds: PlaneBounds): boolean =>
  point.x >= bounds.xMin - EPSILON &&
  point.x <= bounds.xMax + EPSILON &&
  point.y >= bounds.yMin - EPSILON &&
  point.y <= bounds.yMax + EPSILON

/** The name the student sees: the author's label, or the point's number. */
export const markLabel = (target: MarkPoint, index: number): string =>
  target.label?.trim() || String(index + 1)

const coordinate = (value: number, minus: string) => `${value < 0 ? minus : ''}${Math.abs(value)}`

/** `(2, -3)`; pass `'−'` for the minus sign in student-facing text. */
export const formatPoint = (point: PlanePoint, minus = '-'): string =>
  `(${coordinate(point.x, minus)}, ${coordinate(point.y, minus)})`

/** `A(2, 3), B(-4, 1)`: the targets as the author set them. */
export const formatMarkPoints = (points: MarkPoint[]): string =>
  points.map((point, i) => `${markLabel(point, i)}${formatPoint(point)}`).join(', ')

const swappedFrom = (point: PlanePoint, target: PlanePoint) =>
  !samePoint(target, { x: target.y, y: target.x }) && samePoint(point, { x: target.y, y: target.x })

export interface MarkCheck {
  /** Per target: whether its slot holds the right point, null while it is empty. */
  results: Array<boolean | null>
  right: number
  /** Slots whose point has x and y the wrong way round. */
  swapped: number[]
}

/**
 * Grade the student's points, one slot per target. A named target needs its
 * own point; unnamed ones accept their points in any order.
 */
export function checkMarks(targets: MarkPoint[], marked: Array<PlanePoint | null>): MarkCheck {
  const unnamed = targets.filter((target) => !target.label?.trim())
  const claimed = new Set<number>()
  const swapped: number[] = []
  const results = targets.map((target, i): boolean | null => {
    const point = marked[i]
    if (!point) return null
    if (target.label?.trim()) {
      if (samePoint(point, target)) return true
      if (swappedFrom(point, target)) swapped.push(i)
      return false
    }
    const match = unnamed.findIndex((other, k) => !claimed.has(k) && samePoint(point, other))
    if (match >= 0) {
      claimed.add(match)
      return true
    }
    if (unnamed.some((other) => swappedFrom(point, other))) swapped.push(i)
    return false
  })
  return { results, right: results.filter((result) => result === true).length, swapped }
}

/** Why the author's points cannot be marked on this board, or null when they can. */
export function markPointsProblem(answer: MarkPointsAnswer, bounds: PlaneBounds): string | null {
  const { points } = answer
  const snap = snapOf(answer)
  if (!points.length) return 'Add a point for the student to mark'
  if (points.length > MAX_MARK_POINTS) return `At most ${MAX_MARK_POINTS} points`
  if (!(snap > 0)) return 'The snap step must be above 0'
  const labels = new Set<string>()
  for (const [i, point] of points.entries()) {
    const name = `Point ${markLabel(point, i)}`
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return `${name} needs both coordinates`
    }
    if (!samePoint(point, snapPoint(point, snap))) {
      return `${name} ${formatPoint(point)} is between the grid steps of ${snap} that taps snap to`
    }
    if (!insideBounds(point, bounds)) return `${name} ${formatPoint(point)} is outside the board`
    const label = point.label?.trim()
    if (label && labels.has(label)) return `Two points are named ${label}`
    if (label) labels.add(label)
    if (points.slice(0, i).some((other) => samePoint(other, point))) {
      return `Two points are at ${formatPoint(point)}`
    }
  }
  return null
}
