import React from 'react'
import type { QuestionAlgebraBlock } from '@/server/payload/collections/Exercises/types'
import { analyzeAlgebra } from '@/infra/math/algebra/algebra_analysis'
import { ALGEBRA_TECHNIQUE_NAMES } from '@/infra/math/algebra/algebra_types'
import { lineLatex } from '@/infra/math/algebra/algebra_print'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { RichTextDocView } from './RichTextDocView'

interface AlgebraQuestionDocViewProps {
  block: QuestionAlgebraBlock
}

/** Read-only preview of a question_algebra: prompt, then start → final form. */
export const AlgebraQuestionDocView: React.FC<AlgebraQuestionDocViewProps> = ({ block }) => {
  const analysis = analyzeAlgebra(block.source, block.technique)
  return (
    <div className="studio-doc-question">
      {block.prompt.value.trim() && (
        <div className="studio-doc-question-prompt">
          <RichTextDocView block={block.prompt} />
        </div>
      )}
      <div dir="ltr">
        {ALGEBRA_TECHNIQUE_NAMES[block.technique]}:{' '}
        {analysis.ok ? (
          <MathMarkdown
            content={`$${lineLatex(analysis.expression, block.technique)} = ${lineLatex(analysis.result, block.technique)}$`}
          />
        ) : (
          <>
            <MathMarkdown content={`$${block.source}$`} /> ({analysis.error})
          </>
        )}
      </div>
    </div>
  )
}
