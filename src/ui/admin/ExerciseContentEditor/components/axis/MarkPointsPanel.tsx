'use client'

import React from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  MAX_MARK_POINTS,
  SNAP_STEPS,
  markPointsProblem,
  snapOf,
  snapValue,
  type MarkPoint,
  type MarkPointsAnswer,
  type PlaneBounds,
} from '@/infra/math/points/points_marking'

interface MarkPointsPanelProps {
  /** Absent while the board is only a picture. */
  answer: MarkPointsAnswer | undefined
  bounds: PlaneBounds
  onChange: (answer: MarkPointsAnswer | undefined) => void
}

const SNAP_NAMES: Record<(typeof SNAP_STEPS)[number], string> = {
  1: 'Whole numbers',
  0.5: 'Halves',
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'

/** The first letter no point uses yet. */
const freeLabel = (points: MarkPoint[]) =>
  [...LETTERS].find((letter) => !points.some((point) => point.label === letter))

/** A spot inside the board near (1, 1), on the snap grid. */
const startPoint = (bounds: PlaneBounds, snap: number, label?: string): MarkPoint => ({
  x: snapValue(Math.min(bounds.xMax, Math.max(bounds.xMin, 1)), snap),
  y: snapValue(Math.min(bounds.yMax, Math.max(bounds.yMin, 1)), snap),
  ...(label ? { label } : {}),
})

/**
 * Turns an axis board into a question: the points the student must mark,
 * named or not, and the grid step their taps snap to. Live check below.
 */
export const MarkPointsPanel: React.FC<MarkPointsPanelProps> = ({ answer, bounds, onChange }) => {
  if (!answer) {
    return (
      <label className="flex items-center gap-content-gap-xs">
        <input
          type="checkbox"
          checked={false}
          onChange={() =>
            onChange({ kind: 'points', points: [startPoint(bounds, 1, 'A')], snap: 1 })
          }
        />
        The student marks points on the board
      </label>
    )
  }

  const { points } = answer
  const snap = snapOf(answer)
  const problem = markPointsProblem(answer, bounds)
  const setPoints = (next: MarkPoint[]) => onChange({ ...answer, points: next })
  const update = (index: number, change: Partial<MarkPoint>) =>
    setPoints(points.map((point, i) => (i === index ? { ...point, ...change } : point)))

  return (
    <div className="flex flex-col gap-content-gap-xs">
      <label className="flex items-center gap-content-gap-xs">
        <input type="checkbox" checked onChange={() => onChange(undefined)} />
        The student marks points on the board
      </label>
      <div className="panel-items-list">
        {points.map((point, index) => (
          <div key={index} className="panel-item-row">
            <div className="panel-field">
              <span className="panel-field-label">Name</span>
              <input
                type="text"
                className="panel-field-input"
                value={point.label ?? ''}
                maxLength={3}
                style={{ width: 48 }}
                placeholder={String(index + 1)}
                onChange={(e) => update(index, { label: e.target.value.trim() || undefined })}
              />
            </div>
            <div className="panel-field">
              <span className="panel-field-label">X</span>
              <input
                type="number"
                className="panel-field-input"
                step={snap}
                value={point.x}
                onChange={(e) => update(index, { x: Number(e.target.value) })}
              />
            </div>
            <div className="panel-field">
              <span className="panel-field-label">Y</span>
              <input
                type="number"
                className="panel-field-input"
                step={snap}
                value={point.y}
                onChange={(e) => update(index, { y: Number(e.target.value) })}
              />
            </div>
            <button
              type="button"
              className="panel-remove-btn"
              aria-label={`Remove point ${index + 1}`}
              disabled={points.length === 1}
              onClick={() => setPoints(points.filter((_, i) => i !== index))}
            >
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
      {points.length < MAX_MARK_POINTS && (
        <button
          type="button"
          className="panel-add-btn"
          onClick={() =>
            setPoints([
              ...points,
              startPoint(
                bounds,
                snap,
                points.every((p) => p.label) ? freeLabel(points) : undefined,
              ),
            ])
          }
        >
          <Plus size={14} />
          <span>Add point</span>
        </button>
      )}
      <div className="panel-field">
        <span className="panel-field-label">Taps snap to</span>
        <select
          className="panel-field-select"
          value={snap}
          onChange={(e) => onChange({ ...answer, snap: Number(e.target.value) })}
        >
          {SNAP_STEPS.map((step) => (
            <option key={step} value={step}>
              {SNAP_NAMES[step]}
            </option>
          ))}
        </select>
      </div>
      {problem ? (
        <span className="viewport-validation-error">{problem}</span>
      ) : (
        <span className="text-body-sm text-success">
          Named points must go to their own spot; unnamed ones in any order. The green rings on the
          board are the answer; students don&apos;t see them.
        </span>
      )}
    </div>
  )
}
