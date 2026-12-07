import { useState } from 'react'
import {
  recordStep,
  startProgress,
  toLevel,
  type IndependenceLevel,
  type LevelChange,
  type StepOutcome,
} from '@/infra/math/equation/equation_independence'

interface IndependenceOptions {
  /** The block's start level, used when the student has no saved level. */
  startLevel?: IndependenceLevel
  auto: boolean
  /** The block's highest level (equations 4, algebra 3). */
  top: IndependenceLevel
  /** The student's saved level, when the host persists it. */
  level?: IndependenceLevel
  onLevelChange?: (level: IndependenceLevel) => void
}

/**
 * The student's independence level and the streaks that move it. Streaks live
 * here; the level is reported through onLevelChange so the host can save it,
 * and a saved level passed back in takes over.
 */
export function useIndependence({
  startLevel,
  auto,
  top,
  level,
  onLevelChange,
}: IndependenceOptions) {
  const [progress, setProgress] = useState(() => startProgress(toLevel(level ?? startLevel, top)))
  const [savedLevel, setSavedLevel] = useState(level)
  if (level !== savedLevel) {
    setSavedLevel(level)
    const saved = level === undefined ? undefined : toLevel(level, top)
    if (saved !== undefined && saved !== progress.level) setProgress(startProgress(saved))
  }

  const record = (step: StepOutcome): LevelChange => {
    const result = recordStep(progress, step, auto, top)
    setProgress(result.progress)
    if (result.change) onLevelChange?.(result.progress.level)
    return result.change
  }

  const setLevel = (next: IndependenceLevel) => {
    setProgress(startProgress(next))
    onLevelChange?.(next)
  }

  return { progress, record, setLevel }
}
