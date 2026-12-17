import React from 'react'
import type { GeometryProofV1 } from '@/infra/contracts/graphics/geometry-proof.v1'
import { formatProofFact } from '@/infra/utils/graphics/geometry-proof-kinds'

interface GeometryProofSummaryProps {
  proof?: GeometryProofV1
  className?: string
}

/**
 * A "הוכחה" line listing a drawing's goals, shown under the diagram so authors
 * can see the block is a proof. The student's proof player is Web-only; here
 * the diagram is drawn as usual and this line is added under it.
 */
export const GeometryProofSummary: React.FC<GeometryProofSummaryProps> = ({
  proof,
  className = 'mt-2 text-body-sm text-muted-foreground',
}) => {
  if (!proof || proof.goals.length === 0) return null
  return (
    <p dir="rtl" className={className} data-testid="geometry-proof-summary">
      <strong>הוכחה:</strong>{' '}
      {proof.goals.map((goal, index) => (
        <React.Fragment key={index}>
          {index > 0 && ', '}
          <bdi>{formatProofFact(goal)}</bdi>
        </React.Fragment>
      ))}
    </p>
  )
}
