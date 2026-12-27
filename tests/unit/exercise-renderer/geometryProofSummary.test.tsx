// @vitest-environment jsdom
import React from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GeometrySpecV1 } from '@/infra/contracts/graphics/geometry.v1'
import type { QuestionGeometryBlock } from '@/server/payload/collections/Exercises/types'
import { GeometryDocView } from '@/ui/admin/LessonStudio/docViews/GeometryDocView'
import { GeometryProofSummary } from '@/ui/shared/exerciserenderer/blocks/GeometryRenderer/GeometryProofSummary'

// JSXGraph does not run in jsdom.
vi.mock('@/ui/shared/exerciserenderer/blocks/GeometryRenderer', () => ({
  GeometryRenderer: () => <div data-testid="drawing" />,
}))

afterEach(cleanup)

const proof: NonNullable<GeometrySpecV1['proof']> = {
  givens: [{ kind: 'parallel', a: ['A', 'B'], b: ['C', 'D'] }],
  goals: [
    { kind: 'segment_eq', a: ['A', 'M'], b: ['M', 'D'] },
    { kind: 'angle_measure', angle: ['A', 'M', 'B'], degrees: 40 },
  ],
}

const block = (withProof?: typeof proof): QuestionGeometryBlock => ({
  id: 'g1',
  type: 'question_geometry',
  prompt: { type: 'rich_text', format: 'md-math-v1', value: 'הוכיחו', mediaIds: [] },
  geometry: {
    kind: 'euclidean',
    canvas: { width: 400, height: 300 },
    elements: { points: [], lines: [], circles: [], angles: [] },
    ...(withProof ? { proof: withProof } : {}),
  },
})

describe('GeometryProofSummary', () => {
  it('lists the goals, not the givens', () => {
    render(<GeometryProofSummary proof={proof} />)
    const line = screen.getByTestId('geometry-proof-summary')
    expect(line.textContent).toBe('הוכחה: AM = MD, ∠AMB = 40°')
    expect(line.getAttribute('dir')).toBe('rtl')
  })

  it('renders nothing for a drawing without a proof', () => {
    const { container } = render(<GeometryProofSummary proof={undefined} />)
    expect(container.innerHTML).toBe('')
  })
})

describe('GeometryDocView', () => {
  it('draws the diagram and adds the proof line under it', () => {
    render(<GeometryDocView block={block(proof)} />)
    expect(screen.getByTestId('drawing')).toBeTruthy()
    expect(screen.getByTestId('geometry-proof-summary').textContent).toContain('AM = MD')
  })

  it('shows only the diagram for a picture', () => {
    render(<GeometryDocView block={block()} />)
    expect(screen.getByTestId('drawing')).toBeTruthy()
    expect(screen.queryByTestId('geometry-proof-summary')).toBeNull()
  })
})
