'use client'

import React from 'react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import type { GeometryProofFact } from '@/infra/contracts/graphics/geometry-proof.v1'
import {
  PROOF_KINDS,
  PROOF_KIND_SPECS,
  buildProofFact,
  changeProofFactKind,
  parseProofLetters,
  proofFactBoxes,
  proofFactDegrees,
  proofSlotBoxes,
  proofSlotSize,
  type GeometryProofKind,
  type ProofKindSpec,
  type ProofSlot,
} from '@/infra/utils/graphics/geometry-proof-kinds'
import { proofBoxIssue, proofDegreesIssue } from './geometryProofEdits'

interface ProofFactRowProps {
  fact: GeometryProofFact
  pointNames: readonly string[]
  /** Names the row for buttons and screen readers, e.g. "Goal 1". */
  label: string
  onChange: (fact: GeometryProofFact) => void
  onRemove: () => void
}

const GROUP_LABELS: Record<ProofKindSpec['group'], string> = {
  relation: 'Relations',
  shape: 'Shapes',
  structure: 'Structure',
}

/** Example letters for an empty box: "AB" for a segment, "M" for a midpoint. */
function placeholderFor(slot: ProofSlot): string {
  if (slot.type === 'points') return slot.keys.map((key) => key[0].toUpperCase()).join('')
  return 'ABCD'.slice(0, proofSlotSize(slot) ?? 3)
}

/** One fact: its kind, a letter box per point group, and degrees when the kind has them. */
export const ProofFactRow: React.FC<ProofFactRowProps> = ({
  fact,
  pointNames,
  label,
  onChange,
  onRemove,
}) => {
  const spec = PROOF_KIND_SPECS[fact.kind]
  const boxes = proofFactBoxes(fact)
  const degrees = proofFactDegrees(fact)
  const known = new Set(pointNames)
  const layout = proofSlotBoxes(fact.kind, boxes.length)

  const setBoxes = (next: string[][]) => onChange(buildProofFact(fact.kind, next, degrees))
  const setBox = (index: number, text: string) =>
    setBoxes(boxes.map((names, i) => (i === index ? parseProofLetters(text, pointNames) : names)))

  const issues = [
    ...layout.flatMap(({ slot, start, count }) =>
      boxes.slice(start, start + count).map((names) => proofBoxIssue(slot, names, known)),
    ),
    proofDegreesIssue(fact),
  ].filter((issue): issue is string => issue !== null)

  const renderBox = (slot: ProofSlot, index: number) => {
    const issue = proofBoxIssue(slot, boxes[index] ?? [], known)
    return (
      <span className="proof-letter-box-wrap">
        {slot.symbol && <span className="proof-fact-joiner">{slot.symbol}</span>}
        <input
          type="text"
          dir="ltr"
          className={`panel-field-input proof-letter-box${issue ? ' proof-letter-box--invalid' : ''}`}
          size={Math.max(2, proofSlotSize(slot) ?? 4)}
          value={(boxes[index] ?? []).join('')}
          placeholder={placeholderFor(slot)}
          title={issue ?? spec.hint}
          aria-label={`${label} points ${index + 1}`}
          aria-invalid={issue ? true : undefined}
          onChange={(e) => setBox(index, e.target.value)}
        />
      </span>
    )
  }

  return (
    <div className="proof-fact">
      <div className="panel-item-row proof-fact-row">
        <select
          className="panel-field-select"
          aria-label={`${label} kind`}
          value={fact.kind}
          onChange={(e) => onChange(changeProofFactKind(fact, e.target.value as GeometryProofKind))}
        >
          {(Object.keys(GROUP_LABELS) as ProofKindSpec['group'][]).map((group) => (
            <optgroup key={group} label={GROUP_LABELS[group]}>
              {PROOF_KINDS.filter((kind) => PROOF_KIND_SPECS[kind].group === group).map((kind) => (
                <option key={kind} value={kind}>
                  {PROOF_KIND_SPECS[kind].label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>

        {layout.map(({ slot, start, count }) => (
          <React.Fragment key={start}>
            {Array.from({ length: count }, (_, i) => (
              <React.Fragment key={start + i}>
                {i > 0 && <span className="proof-fact-joiner">+</span>}
                {renderBox(slot, start + i)}
              </React.Fragment>
            ))}
            {slot.type === 'tuples' && (
              <>
                <button
                  type="button"
                  className="panel-remove-btn"
                  onClick={() => setBoxes(boxes.slice(0, -1))}
                  disabled={count <= slot.min}
                  title="Remove the last angle"
                >
                  <Minus size={14} />
                </button>
                <button
                  type="button"
                  className="panel-remove-btn"
                  onClick={() => setBoxes([...boxes, []])}
                  title="Add an angle"
                >
                  <Plus size={14} />
                </button>
              </>
            )}
            {slot.after && <span className="proof-fact-joiner">{slot.after}</span>}
          </React.Fragment>
        ))}

        {spec.degrees && (
          <span className="proof-letter-box-wrap">
            <input
              type="number"
              className={`panel-field-input proof-degrees-box${proofDegreesIssue(fact) ? ' proof-letter-box--invalid' : ''}`}
              min={0}
              max={360}
              step="any"
              value={degrees ?? ''}
              aria-label={`${label} degrees`}
              onChange={(e) =>
                onChange(
                  buildProofFact(
                    fact.kind,
                    boxes,
                    e.target.value === '' ? undefined : Number(e.target.value),
                  ),
                )
              }
            />
            <span className="proof-fact-joiner">°</span>
          </span>
        )}

        <button
          type="button"
          className="panel-remove-btn proof-fact-remove"
          onClick={onRemove}
          title={`Remove ${label.toLowerCase()}`}
          aria-label={`Remove ${label.toLowerCase()}`}
        >
          <Trash2 size={14} />
        </button>
      </div>
      {issues.length > 0 && (
        <div className="proof-fact-issues">{[...new Set(issues)].join(' · ')}</div>
      )}
    </div>
  )
}
