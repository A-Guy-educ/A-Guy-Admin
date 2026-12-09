import React from 'react'
import { formatMarkPoints } from '@/infra/math/points/points_marking'
import type { QuestionAxisBlock } from '@/server/payload/collections/Exercises/types'
import { AxisRenderer } from '@/ui/shared/exerciserenderer/blocks/AxisRenderer'
import { NumberLineAnswerView } from '@/ui/shared/exerciserenderer/blocks/NumberLineRenderer'
import { RichTextDocView } from './RichTextDocView'

interface AxisDocViewProps {
  block: QuestionAxisBlock
}

/**
 * Read-only preview of an axis question: prompt above, then the live board
 * and the points the student must mark, or the number line with its answers
 * (numbers in the boxes, numbers to place at their spots). The graph gets
 * `pointer-events: none` in CSS so clicks fall through to the studio's
 * click-to-edit wrapper.
 */
export const AxisDocView: React.FC<AxisDocViewProps> = ({ block }) => {
  const { axis, answer } = block
  return (
    <div className="studio-doc-question studio-doc-graph">
      <div className="studio-doc-question-prompt">
        <RichTextDocView block={block.prompt} placeholder="Untitled axis question" />
      </div>
      <div className="studio-doc-graph-canvas">
        {axis.kind === 'numberLine' ? (
          <NumberLineAnswerView
            spec={axis}
            answer={answer?.kind === 'numberLine' ? answer : undefined}
          />
        ) : (
          <AxisRenderer blockId={block.id} spec={axis} displaySize={block.displaySize} />
        )}
      </div>
      {answer?.kind === 'points' && (
        <div className="studio-doc-answer-line">
          <span className="studio-doc-answer-key" dir="ltr">
            Student marks: {formatMarkPoints(answer.points)}
          </span>
        </div>
      )}
    </div>
  )
}
