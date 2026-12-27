'use client'

import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { GeometrySpecV1 } from '@/infra/contracts'
import {
  geometryScene,
  pickGeometryRef,
  type GeometryRef,
} from '@/infra/utils/graphics/geometry-refs'
import { drawGeometryHighlights } from './geometryHighlights'

const TAP_SLOP_PX = 6

/**
 * Lights up `highlight` on a geometry board and, with `onPick`, reports which
 * segment, angle or shape a tap lands on (null for empty space). Call
 * `onBoard` from the board's onBoardReady and spread `tapHandlers` on an
 * element around the board.
 */
export function useGeometryLinks(
  spec: GeometrySpecV1,
  highlight: readonly GeometryRef[] | undefined,
  onPick: ((ref: GeometryRef | null) => void) | undefined,
) {
  const scene = useMemo(() => geometryScene(spec), [spec])
  const [board, setBoard] = useState<JXG.Board | null>(null)
  const press = useRef<{ x: number; y: number } | null>(null)

  // Redraw when the parts change, not whenever the caller builds a new array.
  const highlightKey = JSON.stringify(highlight ?? [])
  useEffect(() => {
    if (!board || !highlight?.length) return
    return drawGeometryHighlights(board, scene, highlight)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, scene, highlightKey])

  const tapHandlers = onPick
    ? {
        onPointerDown: (e: PointerEvent) => {
          press.current = { x: e.clientX, y: e.clientY }
          // Keeps the press from focusing a drawn shape (JSXGraph gives them a tabindex),
          // which would draw a focus ring around it. Scrolling is unaffected.
          e.preventDefault()
        },
        onPointerUp: (e: PointerEvent) => {
          const start = press.current
          press.current = null
          if (!start || !board) return
          if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP_PX) return
          const [x, y] = board.getUsrCoordsOfMouse(e.nativeEvent) as number[]
          const { unitX = 1, unitY = 1 } = board as unknown as { unitX?: number; unitY?: number }
          // Distances in screen pixels; the offset does not matter.
          const toScreen = (p: { x: number; y: number }) => ({ x: p.x * unitX, y: -p.y * unitY })
          onPick(pickGeometryRef(scene, toScreen({ x, y }), toScreen))
        },
      }
    : {}

  return { onBoard: setBoard, tapHandlers }
}
