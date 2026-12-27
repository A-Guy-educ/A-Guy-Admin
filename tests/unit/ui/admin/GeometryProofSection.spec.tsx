// @vitest-environment jsdom
import React, { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'
import type {
  GeometryProofFact,
  GeometryProofV1,
} from '@/infra/contracts/graphics/geometry-proof.v1'
import { GeometryProofSection } from '@/ui/admin/ExerciseContentEditor/components/geometry/proof/GeometryProofSection'

afterEach(cleanup)

const drawing = (proof?: GeometryProofV1): GeometrySpecV1 => ({
  kind: 'euclidean',
  canvas: { width: 400, height: 300 },
  elements: {
    points: ['A', 'B', 'C', 'D', 'M'].map((name, i) => ({ name, x: i, y: i })),
    lines: [],
    circles: [],
    angles: [],
  },
  ...(proof ? { proof } : {}),
})

/** Keeps the spec in state, like the block editor does, and records every change. */
function setup(initial: GeometrySpecV1 = drawing()) {
  const onChange = vi.fn<(spec: GeometrySpecV1) => void>()
  function Harness() {
    const [spec, setSpec] = useState(initial)
    return (
      <GeometryProofSection
        spec={spec}
        onChange={(next) => {
          onChange(next)
          setSpec(next)
        }}
      />
    )
  }
  render(<Harness />)
  return { latest: () => onChange.mock.calls[onChange.mock.calls.length - 1]?.[0] }
}

const typeInto = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('GeometryProofSection', () => {
  it('starts a proof with one goal on a drawing that has none', () => {
    const { latest } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }))
    expect(latest().proof?.goals).toEqual([{ kind: 'segment_eq', a: ['', ''], b: ['', ''] }])
    expect(screen.getByText('Goals (1)')).toBeTruthy()
  })

  it('adds and removes goals; removing the last goal removes proof', () => {
    const { latest } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }))
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }))
    expect(latest().proof?.goals).toHaveLength(2)

    fireEvent.click(screen.getByRole('button', { name: 'Remove goal 2' }))
    expect(latest().proof?.goals).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'Remove goal 1' }))
    expect(latest()).not.toHaveProperty('proof')
    expect(latest().elements.points).toHaveLength(5)
    expect(screen.queryByText(/Goals \(/)).toBeNull()
  })

  it('drops the givens key with the last given, keeping the goals', () => {
    const goal: GeometryProofFact = { kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }
    const { latest } = setup(drawing({ goals: [goal] }))
    fireEvent.click(screen.getByRole('button', { name: 'Add given' }))
    expect(latest().proof?.givens).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Remove given 1' }))
    expect(latest().proof).toEqual({ goals: [goal] })
  })

  it('reads typed letters into the fact and flags points not in the drawing', () => {
    const { latest } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }))
    typeInto('Goal 1 points 1', 'am')
    expect(latest().proof?.goals[0]).toMatchObject({ a: ['A', 'M'] })

    typeInto('Goal 1 points 2', 'MX')
    expect(latest().proof?.goals[0]).toMatchObject({ b: ['M', 'X'] })
    expect(screen.getByText('"X" is not in the drawing')).toBeTruthy()

    typeInto('Goal 1 points 2', 'MD')
    expect(screen.queryByText(/not in the drawing/)).toBeNull()
  })

  it('stops a box at the size of its kind', () => {
    const { latest } = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Add goal' }))
    typeInto('Goal 1 points 1', 'ABC')
    expect(latest().proof?.goals[0]).toMatchObject({ a: ['A', 'B'] })
  })

  it('sizes the boxes to the kind: a point plus a segment for a midpoint', () => {
    const { latest } = setup(
      drawing({ goals: [{ kind: 'segment_eq', a: ['M', 'B'], b: ['M', 'C'] }] }),
    )
    fireEvent.change(screen.getByLabelText('Goal 1 kind'), { target: { value: 'midpoint' } })
    // Letters carry over box by box, cut to the new sizes.
    expect(latest().proof?.goals[0]).toEqual({ kind: 'midpoint', m: 'M', a: 'M', b: 'C' })
    typeInto('Goal 1 points 2', 'BC')
    expect(latest().proof?.goals[0]).toEqual({ kind: 'midpoint', m: 'M', a: 'B', b: 'C' })
  })

  it('asks for degrees on an angle size and stores them', () => {
    const { latest } = setup(
      drawing({ goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }] }),
    )
    fireEvent.change(screen.getByLabelText('Goal 1 kind'), { target: { value: 'angle_measure' } })
    typeInto('Goal 1 points 1', 'ABC')
    expect(screen.getByText('Enter the degrees')).toBeTruthy()
    typeInto('Goal 1 degrees', '40')
    expect(latest().proof?.goals[0]).toEqual({
      kind: 'angle_measure',
      angle: ['A', 'B', 'C'],
      degrees: 40,
    })
    expect(screen.queryByText('Enter the degrees')).toBeNull()
  })

  it('stores easy mode and goes back to no mode (hard) by default', () => {
    const { latest } = setup(
      drawing({ goals: [{ kind: 'segment_eq', a: ['A', 'B'], b: ['C', 'D'] }] }),
    )
    expect((screen.getByLabelText('Starting mode') as HTMLSelectElement).value).toBe('hard')
    fireEvent.change(screen.getByLabelText('Starting mode'), { target: { value: 'easy' } })
    expect(latest().proof?.mode).toBe('easy')
    fireEvent.change(screen.getByLabelText('Starting mode'), { target: { value: 'hard' } })
    expect(latest().proof).not.toHaveProperty('mode')
  })
})
