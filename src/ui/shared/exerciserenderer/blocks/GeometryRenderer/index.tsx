'use client'

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import type { GeometrySpecV1 } from '@/infra/contracts'
import type { GeometryRef } from '@/infra/utils/graphics/geometry-refs'
import { renderGeometrySpec } from '../../graphics/geometryElements'
import { useGeometryLinks } from '../../graphics/useGeometryLinks'
import { computeBoardSize } from '@/infra/utils/graphics/board-sizing'
import { fitBoundingBoxToBoard } from '@/infra/utils/graphics/bounding-box-fit'
import type { DisplaySize } from '../AxisRenderer'

const JSXGraphBoard = dynamic(
  () => import('../../graphics/JSXGraphBoard').then((m) => ({ default: m.JSXGraphBoard })),
  {
    ssr: false,
    loading: () => <div className="w-full h-64 bg-muted animate-pulse rounded-lg" />,
  },
)

interface GeometryRendererProps {
  blockId: string
  spec: GeometrySpecV1
  /**
   * Legacy field kept for prop compatibility with existing callers.
   * Sizing now comes from the shared sketch rules in `board-sizing.ts`
   * (fixed height, aspect-driven width, container-relative max).
   */
  displaySize?: DisplaySize
  /** Parts to light up, e.g. what the proof row the student is on names. */
  highlight?: readonly GeometryRef[]
  /** Makes the drawing tappable: the segment, angle or shape tapped, or null for empty space. */
  onPick?: (ref: GeometryRef | null) => void
}

export function GeometryRenderer({ blockId, spec, highlight, onPick }: GeometryRendererProps) {
  const links = useGeometryLinks(spec, highlight, onPick)
  const { onBoard } = links
  const handleBoardReady = useCallback(
    (board: JXG.Board) => {
      renderGeometrySpec(board, spec)
      onBoard(board)
    },
    [spec, onBoard],
  )

  const { canvas } = spec
  const boundingBox = useMemo<[number, number, number, number]>(
    () => canvas.boundingBox ?? [0, canvas.height, canvas.width, 0],
    [canvas.boundingBox, canvas.width, canvas.height],
  )

  // JSXGraphBoard's init useEffect depends on `[id]` only — once the board is
  // created for a given block id, it never re-inits, even if `spec` changes
  // afterwards (e.g., fresh block data arriving after the initial render, or
  // parent state updates). That leaves the board rendering stale geometry.
  // Key the board on a hash of the spec so a spec change unmounts (freeBoard
  // runs) and remounts (initBoard + onBoardReady fire) with the fresh data.
  const specKey = useMemo(() => JSON.stringify(spec), [spec])

  // Render the board at the same aspect ratio as the bounding box so 1 unit
  // on x and 1 unit on y produce the same pixel length — otherwise the
  // container gets stretched by CSS max-width and circles come out as
  // ellipses (~1.2:1 aspect on the default 600×400 canvas).
  const [bbXMin, bbYMax, bbXMax, bbYMin] = boundingBox
  const xRange = Math.abs(bbXMax - bbXMin)
  const yRange = Math.abs(bbYMax - bbYMin)

  const containerRef = useRef<HTMLDivElement>(null)
  const [dimensions, setDimensions] = useState({ width: canvas.width, height: canvas.height })

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const recompute = () => {
      const size = computeBoardSize({
        xRange,
        yRange,
        availableWidth: container.clientWidth,
        lockAspect: true,
      })
      setDimensions(size)
    }
    recompute()
    const observer = new ResizeObserver(recompute)
    observer.observe(container)
    return () => observer.disconnect()
  }, [xRange, yRange])

  // The width clamps (min width, 75% cap, narrow screens) can still leave the
  // board a different shape than the bounding box; pad the box to match so
  // JSXGraph never scales x and y differently. Mirrors Web's renderer.
  const fittedBoundingBox = useMemo(
    () => fitBoundingBoxToBoard(boundingBox, dimensions.width, dimensions.height),
    [boundingBox, dimensions.width, dimensions.height],
  )

  return (
    <div
      className="my-4 flex justify-center w-full"
      ref={containerRef}
      style={onPick ? { cursor: 'pointer', WebkitTapHighlightColor: 'transparent' } : undefined}
      {...links.tapHandlers}
    >
      <JSXGraphBoard
        key={specKey}
        id={blockId}
        width={dimensions.width}
        height={dimensions.height}
        boundingBox={fittedBoundingBox}
        showGrid={canvas.grid ?? false}
        showAxis={canvas.axis ?? false}
        onBoardReady={handleBoardReady}
        // A tappable drawing takes the taps itself; JSXGraph's hover would fight its highlights.
        interactive={!onPick && spec.interactive !== false}
        className="border-border"
      />
    </div>
  )
}
