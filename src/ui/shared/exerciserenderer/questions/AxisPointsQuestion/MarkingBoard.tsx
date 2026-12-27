'use client'

import React, { useState } from 'react'
import type { AxisSpecV1 } from '@/infra/contracts'
import type { PlaneBounds, PlanePoint } from '@/infra/math/points/points_marking'
import { AxisRenderer } from '../../blocks/AxisRenderer'
import { useMarkingLayer, type MarkSlot } from './useMarkingLayer'

export interface MarkingBoardProps {
  blockId: string
  spec: AxisSpecV1
  slots: MarkSlot[]
  snap: number
  bounds: PlaneBounds
  disabled: boolean
  onPlace: (point: PlanePoint) => void
  onMove: (slot: number, point: PlanePoint) => void
  onRemove: (slot: number) => void
}

/** The author's axis board with the student's points drawn and edited on top. */
export function MarkingBoard({ blockId, spec, ...layer }: MarkingBoardProps) {
  const [board, setBoard] = useState<JXG.Board | null>(null)
  useMarkingLayer({ board, ...layer })
  return <AxisRenderer blockId={blockId} spec={spec} interactive onBoard={setBoard} />
}
