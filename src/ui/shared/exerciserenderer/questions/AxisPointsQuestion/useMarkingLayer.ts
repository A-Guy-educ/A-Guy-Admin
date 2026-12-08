import { useEffect, useRef } from 'react'
import { cssVarToHex } from '@/infra/contracts/graphics/textColors'
import {
  insideBounds,
  snapPoint,
  type PlaneBounds,
  type PlanePoint,
} from '@/infra/math/points/points_marking'

/** One of the student's points as drawn: its board label, where it is, and how it was graded. */
export interface MarkSlot {
  name?: string
  point: PlanePoint | null
  result: boolean | null
}

interface MarkingLayerOptions {
  board: JXG.Board | null
  /** Memoize these: a new array redraws the student's points. */
  slots: MarkSlot[]
  snap: number
  bounds: PlaneBounds
  disabled: boolean
  onPlace: (point: PlanePoint) => void
  onMove: (slot: number, point: PlanePoint) => void
  onRemove: (slot: number) => void
}

/** A press that moves less than this is a tap, not a drag. */
const TAP_SLOP_PX = 8

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/** Whether a screen position is on the point (JSXGraph has this on points; its types omit it). */
const isOnPoint = (point: JXG.Point, at: [number, number]) =>
  (point as unknown as { hasPoint(x: number, y: number): boolean }).hasPoint(at[0], at[1])

/** Board coordinates of a pointer event; JSXGraph may return homogeneous [1, x, y]. */
function pointerPoint(board: JXG.Board, e: unknown): PlanePoint | null {
  const coords = board.getUsrCoordsOfMouse(e) as number[]
  const [x, y] = coords.length > 2 ? coords.slice(1) : coords
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null
}

/**
 * The student's points on an axis board: a tap on empty grid places one
 * (snapped), dragging moves one, and a tap on one removes it. Graded points
 * turn green or red.
 */
export function useMarkingLayer(options: MarkingLayerOptions) {
  const { board, slots, snap, disabled } = options
  const latest = useRef(options)
  latest.current = options
  const drawn = useRef<Array<JXG.Point | null>>([])

  useEffect(() => {
    if (!board) return
    const colors = {
      idle: cssVarToHex('--text-highlight-5'),
      right: cssVarToHex('--text-highlight-4'),
      wrong: cssVarToHex('--text-highlight-1'),
    }
    board.suspendUpdate()
    const points = slots.map(({ name, point, result }) => {
      if (!point) return null
      const color = result === true ? colors.right : result === false ? colors.wrong : colors.idle
      return board.create('point', [point.x, point.y], {
        name: name ?? '',
        withLabel: !!name,
        size: 5,
        strokeColor: color,
        fillColor: color,
        // Hovering keeps the grade color; a locked board does not react at all.
        highlightStrokeColor: color,
        highlightFillColor: color,
        highlight: !disabled,
        fixed: disabled,
        snapToGrid: true,
        snapSizeX: snap,
        snapSizeY: snap,
        // The coordinates are the answer: no info box while dragging.
        showInfobox: false,
        // Not focusable, so a press leaves no focus ring around the point.
        tabindex: null,
        label: { fontSize: 14, strokeColor: color, offset: [8, 10], fontFamily: 'Times New Roman' },
      }) as JXG.Point
    })
    board.unsuspendUpdate()
    drawn.current = points
    return () => {
      for (const point of points) {
        try {
          if (point) board.removeObject(point)
        } catch {
          /* the board may already be freed */
        }
      }
    }
  }, [board, slots, snap, disabled])

  useEffect(() => {
    if (!board) return
    // Where a press started, the point it grabbed, and that point's offset from the pointer.
    let press: { at: [number, number]; slot: number; offset: PlanePoint } | null = null

    const onDown = (e: unknown) => {
      const at = board.getMousePosition(e)
      const slot = drawn.current.findIndex((p) => !!p && isOnPoint(p, at))
      const grabbed = drawn.current[slot]
      const pointer = pointerPoint(board, e)
      const offset =
        grabbed && pointer
          ? { x: grabbed.X() - pointer.x, y: grabbed.Y() - pointer.y }
          : { x: 0, y: 0 }
      press = { at, slot, offset }
    }

    const onUp = (e: unknown) => {
      const start = press
      press = null
      const { disabled, snap, bounds, onPlace, onMove, onRemove } = latest.current
      if (!start || disabled) return
      const at = board.getMousePosition(e)
      const moved = Math.hypot(at[0] - start.at[0], at[1] - start.at[1]) > TAP_SLOP_PX
      const pointer = pointerPoint(board, e)
      if (start.slot >= 0) {
        if (!moved) return onRemove(start.slot)
        if (!pointer) return
        // From where the pointer let go, not the drawn point: JSXGraph may not
        // have caught up with the last moves of a quick drag.
        const point = snapPoint(
          { x: pointer.x + start.offset.x, y: pointer.y + start.offset.y },
          snap,
        )
        return onMove(start.slot, {
          x: clamp(point.x, bounds.xMin, bounds.xMax),
          y: clamp(point.y, bounds.yMin, bounds.yMax),
        })
      }
      if (moved) return
      const tapped = pointer
      const point = tapped && snapPoint(tapped, snap)
      if (point && insideBounds(point, bounds)) onPlace(point)
    }

    board.on('down', onDown)
    board.on('up', onUp)
    return () => {
      board.off('down', onDown)
      board.off('up', onUp)
    }
  }, [board])
}
