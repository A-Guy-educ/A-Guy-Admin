'use client'

import React, { useMemo, useRef, useState } from 'react'
import type { NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import {
  blankTicks,
  keyOf,
  lineTicks,
  numberLatex,
  placeOnLine,
  readNumber,
  toNumber,
  valueKey,
  type NumberLineAnswer,
} from '@/infra/math/numberline/numberline'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'

/** A number the student placed, drawn on the line. */
export interface LinePoint {
  value: number
  /** LaTeX shown above the point. */
  label: string
  result: boolean | null
}

export interface LineInteraction {
  disabled: boolean
  onPlace: (value: number) => void
  onMove: (index: number, value: number) => void
  onRemove: (index: number) => void
}

interface NumberLineViewProps {
  spec: NumberLineSpecV1
  /** Ticks (by value key) with a box under them instead of their number. */
  boxes?: string[]
  /** What fills box i (in line order); an empty box when absent. */
  renderBox?: (index: number) => React.ReactNode
  points?: LinePoint[]
  /** Placing points by pressing the line; a picture without it. */
  interaction?: LineInteraction
}

/** A press closer than this to a tick lands on it. */
const MAGNET_PX = 10
/** A press this close to a point grabs it. */
const HIT_PX = 14
/** A press that moves less than this is a tap. */
const TAP_SLOP_PX = 6

/** The line sits this far down the 112px strip; ticks, points and the press area follow it. */
const LINE_Y = 49

/**
 * Laid out with inline styles: Admin has no Tailwind and no root color tokens,
 * so the line is drawn in the text color and points use the design tokens
 * with Web's values as fallbacks.
 */
const TONES = {
  idle: 'hsl(var(--primary, 353 73% 29%))',
  right: 'hsl(var(--success, 142 71% 45%))',
  wrong: 'hsl(var(--destructive, 0 84% 60%))',
}
const toneOf = (result: boolean | null) =>
  result === true ? TONES.right : result === false ? TONES.wrong : TONES.idle

const at = (style: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', ...style })
const CENTERED: React.CSSProperties = { transform: 'translateX(-50%)', textAlign: 'center' }
const EMPTY_BOX: React.CSSProperties = {
  display: 'inline-block',
  width: 48,
  height: 28,
  borderRadius: 6,
  border: '2px solid currentColor',
  opacity: 0.45,
}

/**
 * A number line drawn in HTML (it stays left to right, in Hebrew too, and
 * prints as it is): ticks with their numbers or boxes, and the student's
 * points. Pressing the line places a point; a point is dragged to move it
 * and tapped to remove it.
 */
export function NumberLineView({
  spec,
  boxes,
  renderBox,
  points,
  interaction,
}: NumberLineViewProps) {
  const line = useMemo(() => lineTicks(spec), [spec])
  const stripRef = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; index: number } | null>(null)
  const [drag, setDrag] = useState<{ index: number; value: number } | null>(null)

  if (!line.ok) {
    return <p style={{ fontSize: 14, opacity: 0.7 }}>{line.error}</p>
  }
  const [min, max] = [toNumber(line.min), toNumber(line.max)]
  const percent = (value: number) => `${((value - min) / (max - min)) * 100}%`
  const hidden = new Set((spec.hidden ?? []).map(keyOf))
  const boxIndex = new Map((boxes ?? []).map((text, i) => [keyOf(text), i]))

  const valueAt = (clientX: number) => {
    const rect = stripRef.current!.getBoundingClientRect()
    const raw = min + ((clientX - rect.left) / rect.width) * (max - min)
    return placeOnLine(raw, line.ticks, (MAGNET_PX / rect.width) * (max - min))
  }
  const pointAt = (clientX: number) => {
    const rect = stripRef.current!.getBoundingClientRect()
    return (points ?? []).findIndex((point) => {
      const x = rect.left + ((point.value - min) / (max - min)) * rect.width
      return Math.abs(x - clientX) <= HIT_PX
    })
  }

  const active = interaction && !interaction.disabled
  const handlers = active
    ? {
        onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
          const index = pointAt(e.clientX)
          press.current = { x: e.clientX, index }
          if (index >= 0) e.currentTarget.setPointerCapture?.(e.pointerId)
        },
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
          const start = press.current
          if (!start || start.index < 0 || Math.abs(e.clientX - start.x) <= TAP_SLOP_PX) return
          setDrag({ index: start.index, value: valueAt(e.clientX) })
        },
        onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
          const start = press.current
          press.current = null
          setDrag(null)
          if (!start) return
          const moved = Math.abs(e.clientX - start.x) > TAP_SLOP_PX
          if (start.index >= 0) {
            if (moved) interaction.onMove(start.index, valueAt(e.clientX))
            else interaction.onRemove(start.index)
          } else if (!moved) interaction.onPlace(valueAt(e.clientX))
        },
        onPointerCancel: () => {
          press.current = null
          setDrag(null)
        },
      }
    : {}

  return (
    <div
      dir="ltr"
      style={{ width: '100%', boxSizing: 'border-box', padding: '8px 32px', userSelect: 'none' }}
    >
      <div ref={stripRef} style={{ position: 'relative', height: 112 }}>
        {/* The line, past both ends, with an arrow to the right */}
        <div
          style={at({
            left: -20,
            right: -24,
            top: LINE_Y - 1,
            height: 2,
            background: 'currentColor',
          })}
        />
        <div
          style={at({
            right: -28,
            top: LINE_Y - 6,
            borderTop: '6px solid transparent',
            borderBottom: '6px solid transparent',
            borderLeft: '10px solid currentColor',
          })}
        />

        {line.ticks.map((tick) => {
          const key = valueKey(tick)
          const box = boxIndex.get(key)
          return (
            <div
              key={key}
              style={at({ ...CENTERED, left: percent(toNumber(tick)), top: LINE_Y - 8 })}
            >
              <div style={{ width: 2, height: 16, margin: '0 auto', background: 'currentColor' }} />
              <div style={{ marginTop: 4, minHeight: 32, whiteSpace: 'nowrap', fontSize: 14 }}>
                {box !== undefined ? (
                  (renderBox?.(box) ?? <span style={EMPTY_BOX} />)
                ) : hidden.has(key) ? null : (
                  <MathMarkdown content={`$${numberLatex(tick, spec.format)}$`} />
                )}
              </div>
            </div>
          )
        })}

        {(points ?? []).map((point, i) => {
          const left = percent(drag?.index === i ? drag.value : point.value)
          const color = toneOf(point.result)
          return (
            <React.Fragment key={i}>
              {/* The label sits just above the point, whatever its height */}
              <div
                style={at({
                  ...CENTERED,
                  left,
                  top: 0,
                  height: LINE_Y - 12,
                  display: 'flex',
                  alignItems: 'flex-end',
                  color,
                  fontSize: 14,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                })}
              >
                <MathMarkdown content={`$${point.label}$`} />
              </div>
              <div
                data-testid="number-line-point"
                data-result={point.result === null ? 'none' : point.result ? 'right' : 'wrong'}
                style={at({
                  ...CENTERED,
                  left,
                  top: LINE_Y - 8,
                  width: 16,
                  height: 16,
                  borderRadius: '50%',
                  background: color,
                  pointerEvents: 'none',
                })}
              />
            </React.Fragment>
          )
        })}

        {active && (
          <div
            data-testid="number-line-press"
            style={at({
              left: 0,
              right: 0,
              top: LINE_Y - 28,
              height: 40,
              cursor: 'pointer',
              touchAction: 'none',
            })}
            {...handlers}
          />
        )}
      </div>
    </div>
  )
}

/** The line with its answer shown, for authors: numbers in the boxes, numbers to place at their spots. */
export function NumberLineAnswerView({
  spec,
  answer,
}: {
  spec: NumberLineSpecV1
  answer?: Pick<NumberLineAnswer, 'blanks' | 'marks'>
}) {
  const boxes = answer ? blankTicks(answer) : []
  const points = (answer?.marks ?? []).flatMap((text): LinePoint[] => {
    const value = readNumber(text)
    return value
      ? [{ value: toNumber(value), label: numberLatex(value, spec.format), result: null }]
      : []
  })
  return (
    <NumberLineView
      spec={spec}
      boxes={boxes.map(valueKey)}
      renderBox={(i) => (
        <span
          style={{
            display: 'inline-block',
            padding: '0 6px',
            borderRadius: 6,
            border: `2px solid ${TONES.right}`,
            color: TONES.right,
          }}
        >
          <MathMarkdown content={`$${numberLatex(boxes[i], spec.format)}$`} />
        </span>
      )}
      points={points}
    />
  )
}
