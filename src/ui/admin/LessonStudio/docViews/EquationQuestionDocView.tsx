import React from 'react'
import type { QuestionEquationBlock } from '@/server/payload/collections/Exercises/types'
import { solveEquation } from '@/infra/math/equation/equation_analysis'
import { fractionLatex } from '@/infra/math/equation/equation_fraction'
import { dynamicEquationOf } from '@/infra/math/equation/equation_source'
import { analyzeSystem } from '@/infra/math/system/system_analysis'
import { pairLatex, systemPairOf, systemSourcesOf } from '@/infra/math/system/system_source'
import { SYSTEM_METHOD_NAMES } from '@/infra/math/system/system_types'
import { MathMarkdown } from '@/ui/shared/primitives/MathMarkdown'
import { RichTextDocView } from './RichTextDocView'

interface EquationQuestionDocViewProps {
  block: QuestionEquationBlock
}

/**
 * Read-only preview of a question_equation: prompt, starting equation, then
 * each step's correct option and the line it produces. Dynamic mode has no
 * authored steps, so it shows the solution instead.
 */
function dynamicSolution(block: QuestionEquationBlock): string | null {
  const start = block.mode === 'dynamic' ? dynamicEquationOf(block) : null
  const solutions = start && solveEquation(start)
  return solutions ? solutions.map(fractionLatex).join(',\\ ') : null
}

/** A system: both equations under one brace, then x and y and the method. */
function SystemDocView({ block }: EquationQuestionDocViewProps) {
  const pair = systemPairOf(block)
  const sources = systemSourcesOf(block)
  const analysis = sources ? analyzeSystem(sources, block.systemMethod ?? null) : null
  const method = block.systemMethod ? SYSTEM_METHOD_NAMES[block.systemMethod] : 'Student picks'
  return (
    <div dir="ltr">
      {pair && <MathMarkdown content={`$${pairLatex(pair)}$`} />}
      <div>
        {method} →{' '}
        <MathMarkdown
          content={
            analysis?.ok
              ? `$x = ${fractionLatex(analysis.solution.x)},\\ y = ${fractionLatex(analysis.solution.y)}$`
              : '?'
          }
        />
      </div>
    </div>
  )
}

export const EquationQuestionDocView: React.FC<EquationQuestionDocViewProps> = ({ block }) => (
  <div className="studio-doc-question">
    {block.prompt.value.trim() && (
      <div className="studio-doc-question-prompt">
        <RichTextDocView block={block.prompt} />
      </div>
    )}
    {block.mode === 'system' ? (
      <SystemDocView block={block} />
    ) : (
      <div dir="ltr">
        <MathMarkdown content={`$${block.equation.left} = ${block.equation.right}$`} />
      </div>
    )}
    {block.mode === 'system' ? null : block.mode === 'dynamic' ? (
      <div dir="ltr">
        Dynamic steps → <MathMarkdown content={`$x = ${dynamicSolution(block) ?? '?'}$`} />
      </div>
    ) : (
      <ol className="studio-doc-matching" dir="ltr">
        {block.steps.map((step) => {
          const correct = step.options.find((o) => o.id === step.correctOptionId)
          return (
            <li key={step.id} className="studio-doc-matching-row">
              <span className="studio-doc-matching-left">
                <MathMarkdown content={`$${correct?.label ?? '?'}$`} />
              </span>
              <span className="studio-doc-matching-arrow" aria-hidden="true">
                →
              </span>
              <span className="studio-doc-matching-right">
                <MathMarkdown content={`$${step.result.left} = ${step.result.right}$`} />
              </span>
            </li>
          )
        })}
      </ol>
    )}
  </div>
)
