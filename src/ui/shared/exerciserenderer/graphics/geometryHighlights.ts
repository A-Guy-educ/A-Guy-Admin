/* eslint-disable @typescript-eslint/no-explicit-any */
import { cssVarToHex } from '@/infra/contracts/graphics/textColors'
import type { GeometryRef, GeometryScene, Vec } from '@/infra/utils/graphics/geometry-refs'
import { computeAngleMarker } from './geometryAngleMarkers'

/** The design token linked parts light up in; proof rows linked to them are tinted with it too. */
export const GEOMETRY_LINK_COLOR_VAR = '--text-highlight-2'
/** The same token as a CSS colour at `alpha`, with its default for pages that lack it (Admin). */
export const geometryLinkTint = (alpha: number) =>
  `hsl(var(${GEOMETRY_LINK_COLOR_VAR}, 21 90% 48%) / ${alpha})`

// Under every drawn line (polygon sides sit on 5, lines on 7) and over shape fills (3),
// like a highlighter pen.
const HIGHLIGHT_LAYER = 4
const STROKE_PX = 9
const ANGLE_RADIUS_PX = 32

/** Draws `refs` over the board; the returned function removes them. */
export function drawGeometryHighlights(
  board: JXG.Board,
  scene: GeometryScene,
  refs: readonly GeometryRef[],
): () => void {
  const color = cssVarToHex(GEOMETRY_LINK_COLOR_VAR)
  const { unitX = 1, unitY = 1 } = board as unknown as { unitX?: number; unitY?: number }
  const created: any[] = []
  const curve = (pts: Vec[], attrs: Record<string, unknown>) =>
    created.push(
      board.create('curve', [pts.map((p) => p.x), pts.map((p) => p.y)], {
        fixed: true,
        highlight: false,
        layer: HIGHLIGHT_LAYER,
        strokeColor: color,
        strokeOpacity: 0.45,
        strokeWidth: STROKE_PX,
        lineCap: 'round',
        fillColor: 'none',
        ...attrs,
      }),
    )

  board.suspendUpdate()
  for (const ref of refs) {
    const pts = ref.points.map((name) => scene.points.get(name))
    if (pts.some((p) => !p)) continue
    const [a, b, c] = pts as Vec[]
    if (ref.kind === 'segment') curve([a, b], {})
    else if (ref.kind === 'polygon') {
      curve([...(pts as Vec[]), a], { fillColor: color, fillOpacity: 0.15 })
    } else {
      const marker = computeAngleMarker({
        center: b,
        ray1: a,
        ray2: c,
        radiusPx: ANGLE_RADIUS_PX,
        unitX,
        unitY,
        square: false,
        labelHalfPx: 0,
      })
      if (marker) curve(marker.fill, { fillColor: color, fillOpacity: 0.4, strokeWidth: 0 })
    }
  }
  board.unsuspendUpdate()

  return () => {
    try {
      board.removeObject(created)
    } catch {
      /* the board was freed first */
    }
  }
}
