/**
 * Independence levels: how much of each step the student writes alone.
 * 1 picks a move and the sides are filled in, 2 also writes the right side,
 * 3 writes both sides, 4 writes the move and both sides with no options.
 * Clean steps move the student up; a run of struggling steps moves them down.
 */
export type IndependenceLevel = 1 | 2 | 3 | 4

export const INDEPENDENCE_LEVELS: readonly IndependenceLevel[] = [1, 2, 3, 4]

/** Helpful steps in a row, with no hint or wrong try, to move up a level. */
export const LEVEL_UP_AFTER = 2
/** Steps in a row with a hint, a wrong try or an unhelpful move, to move down a level. */
export const LEVEL_DOWN_AFTER = 3

export interface LevelProgress {
  level: IndependenceLevel
  clean: number
  struggling: number
}

export interface StepOutcome {
  helpful: boolean
  hinted: boolean
  attempts: number
}

export type LevelChange = 'up' | 'down' | null

/** A stored or authored level, kept within 1–4 (1 when missing). */
export function toLevel(value: unknown): IndependenceLevel {
  const n = typeof value === 'number' ? Math.round(value) : 1
  return Math.min(4, Math.max(1, n)) as IndependenceLevel
}

export const startProgress = (level: IndependenceLevel): LevelProgress => ({
  level,
  clean: 0,
  struggling: 0,
})

/** Count the step toward moving up or down; with `auto` off the level never changes. */
export function recordStep(
  progress: LevelProgress,
  step: StepOutcome,
  auto: boolean,
): { progress: LevelProgress; change: LevelChange } {
  const clean = step.helpful && !step.hinted && step.attempts === 0
  const next = clean
    ? { ...progress, clean: progress.clean + 1, struggling: 0 }
    : { ...progress, clean: 0, struggling: progress.struggling + 1 }
  if (auto && next.clean >= LEVEL_UP_AFTER && next.level < 4) {
    return { progress: startProgress(toLevel(next.level + 1)), change: 'up' }
  }
  if (auto && next.struggling >= LEVEL_DOWN_AFTER && next.level > 1) {
    return { progress: startProgress(toLevel(next.level - 1)), change: 'down' }
  }
  return { progress: next, change: null }
}
