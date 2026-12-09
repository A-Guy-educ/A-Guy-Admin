'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import { ExerciseBlockDefaults } from '@/server/payload/collections/Exercises/defaults'

interface AddBlockButtonProps {
  onAdd: (block: ContentBlock) => void
}

// Every block type exposed by `ExerciseBlockDefaults` — the studio now
// renders inline editors for the graph/geometry/matching/media types via
// `InlineBlockRenderer`, so there's no reason to hide them behind the
// section-doc-page JSON escape hatch anymore.
const STUDIO_BLOCK_MENU: ReadonlyArray<{ key: keyof typeof ExerciseBlockDefaults; label: string }> =
  [
    { key: 'rich_text', label: 'Rich text' },
    { key: 'question_mcq', label: 'Multiple choice' },
    { key: 'question_select', label: 'True / False' },
    { key: 'question_free_response', label: 'Free response' },
    { key: 'question_fill_blanks', label: 'Fill in the blanks' },
    { key: 'question_table', label: 'Table' },
    { key: 'question_matching', label: 'Matching' },
    { key: 'question_equation', label: 'Equation' },
    { key: 'question_equation_system', label: 'System of equations' },
    { key: 'question_algebra', label: 'Algebra technique' },
    { key: 'question_proof', label: 'Proof' },
    { key: 'question_axis', label: 'Axis graph' },
    { key: 'question_axis_points', label: 'Mark points' },
    { key: 'question_number_line', label: 'Number line' },
    { key: 'question_multi_axis', label: 'Multi-axis graph' },
    { key: 'question_geometry', label: 'Geometry' },
    { key: 'svg', label: 'SVG' },
    { key: 'latex', label: 'LaTeX' },
    { key: 'html', label: 'HTML' },
    { key: 'media', label: 'Media' },
  ]

/**
 * Inline "+ Add block" button that opens a small popover of block types.
 * Selecting a type calls `onAdd` with a freshly-built block from the shared
 * `ExerciseBlockDefaults` factory — the parent decides where the block goes
 * (appended to a section's or exercise's `content.blocks`).
 */
export const AddBlockButton: React.FC<AddBlockButtonProps> = ({ onAdd }) => {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const clickHandler = (e: MouseEvent) => {
      const root = rootRef.current
      if (!root || (e.target instanceof Node && root.contains(e.target))) return
      setOpen(false)
    }
    // Escape dismissal matches AddChildButton so keyboard users get a
    // consistent close path across every studio-add affordance.
    const keyHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', clickHandler)
    document.addEventListener('keydown', keyHandler)
    return () => {
      document.removeEventListener('mousedown', clickHandler)
      document.removeEventListener('keydown', keyHandler)
    }
  }, [open])

  const handlePick = useCallback(
    (key: keyof typeof ExerciseBlockDefaults) => {
      const factory = ExerciseBlockDefaults[key]
      if (!factory) return
      onAdd(factory())
      setOpen(false)
    },
    [onAdd],
  )

  return (
    <div ref={rootRef} className="studio-add-wrapper">
      <button
        type="button"
        className="studio-add-btn"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span aria-hidden="true">+</span> Add block
      </button>
      {open && (
        <div className="studio-add-menu" role="menu">
          {STUDIO_BLOCK_MENU.map((entry) => (
            <button
              key={entry.key}
              type="button"
              role="menuitem"
              className="studio-add-menu-item"
              onClick={() => handlePick(entry.key)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
