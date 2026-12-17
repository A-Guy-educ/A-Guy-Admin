'use client'

import React from 'react'
import { Plus } from 'lucide-react'
import type { GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'
import type { GeometryProofV1 } from '@/infra/contracts/graphics/geometry-proof.v1'
import { ProofFactRow } from './ProofFactRow'
import {
  addProofFact,
  removeProofFact,
  replaceProofFact,
  setProofMode,
  startProof,
  withGeometryProof,
  type ProofList,
  type ProofMode,
} from './geometryProofEdits'

interface GeometryProofSectionProps {
  spec: GeometrySpecV1
  onChange: (spec: GeometrySpecV1) => void
}

const LISTS: ReadonlyArray<{
  list: ProofList
  title: string
  row: string
  hint: string
}> = [
  {
    list: 'goals',
    title: 'Goals',
    row: 'Goal',
    hint: 'What the student proves. Removing the last goal makes the drawing a picture again.',
  },
  {
    list: 'givens',
    title: 'Extra givens',
    row: 'Given',
    hint:
      "Only what the drawing can't show. Triangles, tick marks, angle arcs, right-angle squares, " +
      'points on drawn lines and angle labels with a degree sign (40°) already count. ' +
      'A bare label like "1" names an angle; it is not its size.',
  },
]

/**
 * The "Proof" part of a geometry block: goals the student proves, givens the
 * drawing can't show, and the mode the student starts in. No goals, no proof.
 */
export const GeometryProofSection: React.FC<GeometryProofSectionProps> = ({ spec, onChange }) => {
  const { proof } = spec
  const pointNames = spec.elements.points.map((p) => p.name)
  const setProof = (next: GeometryProofV1 | undefined) => onChange(withGeometryProof(spec, next))

  if (!proof) {
    return (
      <div className="geometry-proof-section">
        <div className="panel-empty-hint">
          Add a goal to make this drawing a proof the student writes step by step.
        </div>
        <button type="button" className="panel-add-btn" onClick={() => setProof(startProof())}>
          <Plus size={14} />
          <span>Add goal</span>
        </button>
      </div>
    )
  }

  return (
    <div className="geometry-proof-section">
      {LISTS.map(({ list, title, row, hint }) => {
        const facts = list === 'goals' ? proof.goals : (proof.givens ?? [])
        return (
          <div key={list} className="panel-subsection">
            <div className="panel-subsection-header">
              <span className="panel-subsection-title">
                {title} ({facts.length})
              </span>
              <button
                type="button"
                className="panel-add-btn"
                onClick={() => setProof(addProofFact(proof, list))}
              >
                <Plus size={14} />
                <span>Add {row.toLowerCase()}</span>
              </button>
            </div>
            <div className="panel-empty-hint">{hint}</div>
            {facts.map((fact, index) => (
              <ProofFactRow
                key={index}
                fact={fact}
                pointNames={pointNames}
                label={`${row} ${index + 1}`}
                onChange={(next) => setProof(replaceProofFact(proof, list, index, next))}
                onRemove={() => setProof(removeProofFact(proof, list, index))}
              />
            ))}
          </div>
        )
      })}

      <div className="panel-field">
        <span className="panel-field-label">Starting mode</span>
        <select
          className="panel-field-select"
          aria-label="Starting mode"
          value={proof.mode ?? 'hard'}
          onChange={(e) => setProof(setProofMode(proof, e.target.value as ProofMode))}
        >
          <option value="hard">Hard: the student picks each reason</option>
          <option value="easy">Easy: the engine finds each reason</option>
        </select>
        <span className="panel-empty-hint">Students can switch modes while they work.</span>
      </div>
    </div>
  )
}
