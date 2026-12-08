import React from 'react'
import { formatMarkPoints } from '@/infra/math/points/points_marking'
import type { QuestionAxisBlock } from '@/server/payload/collections/Exercises/types'
import { AxisRenderer } from '@/ui/shared/exerciserenderer/blocks/AxisRenderer'
import { RichTextDocView } from './RichTextDocView'

interface AxisDocViewProps {
  block: QuestionAxisBlock
}

/**
 * Read-only preview of an axis question: prompt above, live JSXGraph render
 * below, then the points the student must mark when it is a marking question.
 * The graph gets `pointer-events: none` in CSS so clicks fall through to the
 * studio's click-to-edit wrapper.
 */
export const AxisDocView: React.FC<AxisDocViewProps> = ({ block }) => {
  return (
    <div className="studio-doc-question studio-doc-graph">
      <div className="studio-doc-question-prompt">
        <RichTextDocView block={block.prompt} placeholder="Untitled axis question" />
      </div>
      <div className="studio-doc-graph-canvas">
        <AxisRenderer blockId={block.id} spec={block.axis} displaySize={block.displaySize} />
      </div>
      {block.answer?.kind === 'points' && (
        <div className="studio-doc-answer-line">
          <span className="studio-doc-answer-key" dir="ltr">
            Student marks: {formatMarkPoints(block.answer.points)}
          </span>
        </div>
      )}
    </div>
  )
}
