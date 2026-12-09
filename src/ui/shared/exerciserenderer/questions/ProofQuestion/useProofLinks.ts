'use client'

import { useMemo, useState } from 'react'
import type { GeometrySpecV1 } from '@/infra/contracts'
import type { ProofTable } from '@/server/payload/collections/Exercises/types'
import {
  findGeometryRefs,
  geometryScene,
  sameGeometryRef,
  type GeometryRef,
} from '@/infra/utils/graphics/geometry-refs'

export interface ProofLinks {
  /** What the drawing lights up. */
  highlight: GeometryRef[]
  /** The row the student is on, and the rows naming what they tapped in the drawing. */
  isLinked: (row: number) => boolean
  rowProps: (row: number) => {
    onPointerEnter: () => void
    onFocus: () => void
    onClick: () => void
  }
  tableProps: { onPointerLeave: () => void }
  /** The option the student is on in an open dropdown; null once it closes. */
  previewOption: (text: string | null) => void
  /** A tap on the drawing; tapping the same part again, or empty space, clears it. */
  pick: (ref: GeometryRef | null) => void
}

/** A row's words: its text cells, and in its blanks whatever the student chose. */
function rowText(table: ProofTable, cellValues: Record<string, string>, row: number): string {
  return table.rowsData[row]
    .map((cell, col) => {
      const key = `${row}-${col}`
      return cell === '' && table.options[key] ? (cellValues[key] ?? '') : cell
    })
    .join(' ')
}

/**
 * Links a proof table to its geometry drawing. The segments, angles and
 * triangles a row names light up while the student is on the row (hover,
 * keyboard focus, or a tap that keeps it), or on an option in an open
 * dropdown. A tap on the drawing lights up that part and the rows naming it.
 * Null without a geometry drawing.
 */
export function useProofLinks(
  table: ProofTable,
  cellValues: Record<string, string>,
  spec: GeometrySpecV1 | undefined,
): ProofLinks | null {
  const scene = useMemo(() => (spec ? geometryScene(spec) : null), [spec])
  const rowRefs = useMemo(
    () =>
      table.rowsData.map((_, row) =>
        scene ? findGeometryRefs(rowText(table, cellValues, row), scene) : [],
      ),
    [table, cellValues, scene],
  )
  const [hoverRow, setHoverRow] = useState<number | null>(null)
  const [keptRow, setKeptRow] = useState<number | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [picked, setPicked] = useState<GeometryRef | null>(null)
  const activeRow = hoverRow ?? keptRow

  const highlight = useMemo(() => {
    if (!scene) return []
    if (preview !== null) return findGeometryRefs(preview, scene)
    const refs = activeRow === null ? [] : (rowRefs[activeRow] ?? [])
    return picked && !refs.some((ref) => sameGeometryRef(ref, picked, scene))
      ? [...refs, picked]
      : refs
  }, [scene, preview, activeRow, rowRefs, picked])

  if (!scene) return null
  return {
    highlight,
    isLinked: (row) =>
      row === activeRow ||
      (picked !== null && rowRefs[row].some((ref) => sameGeometryRef(ref, picked, scene))),
    rowProps: (row) => ({
      onPointerEnter: () => setHoverRow(row),
      // On touch, focus comes after the pointer has left; keeping the row avoids a stuck hover.
      onFocus: () => setKeptRow(row),
      onClick: () => setKeptRow(row),
    }),
    tableProps: { onPointerLeave: () => setHoverRow(null) },
    previewOption: setPreview,
    pick: (ref) => {
      setKeptRow(null)
      setPicked((current) =>
        ref && !(current && sameGeometryRef(current, ref, scene)) ? ref : null,
      )
    },
  }
}
