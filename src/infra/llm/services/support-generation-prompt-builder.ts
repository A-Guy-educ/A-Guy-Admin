/**
 * Prompt builder for support generation
 * Extracts block context into a structured user prompt
 */
import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import { analyzeAlgebra } from '@/infra/math/algebra/algebra_analysis'
import { lineLatex } from '@/infra/math/algebra/algebra_print'
import { ALGEBRA_TECHNIQUE_NAMES } from '@/infra/math/algebra/algebra_types'
import { solveEquation } from '@/infra/math/equation/equation_analysis'
import { fractionLatex } from '@/infra/math/equation/equation_fraction'
import { dynamicEquationOf } from '@/infra/math/equation/equation_source'
import { numberLineAnswerKey } from '@/infra/math/numberline/numberline'
import { formatMarkPoints } from '@/infra/math/points/points_marking'
import { analyzeSystem } from '@/infra/math/system/system_analysis'
import { systemSourcesOf } from '@/infra/math/system/system_source'

export interface SupportPromptInput {
  block: ContentBlock
  exerciseTitle?: string
  targetFields: ('hints' | 'solution' | 'fullSolution')[]
}

export function buildSupportUserPrompt(input: SupportPromptInput): string {
  const { block, exerciseTitle } = input
  const parts: string[] = []

  if (exerciseTitle) {
    parts.push(`Exercise: "${exerciseTitle}"`)
  }

  parts.push(`Block Type: ${block.type}`)
  if ('variant' in block) {
    parts.push(`Variant: ${(block as { variant: string }).variant}`)
  }

  parts.push('')
  parts.push(`Question: ${extractPromptText(block)}`)
  parts.push('')
  parts.push(`Answer/Correct Response: ${extractAnswerText(block)}`)

  if (hasOptions(block)) {
    parts.push('')
    parts.push(`Options: ${extractOptionsText(block)}`)
  }

  parts.push('')
  parts.push('Return a JSON object with ALL three keys: "hints", "solution", "fullSolution".')

  return parts.join('\n')
}

function extractPromptText(block: ContentBlock): string {
  if ('prompt' in block && block.prompt) {
    return block.prompt.value || '(empty prompt)'
  }
  return '(no prompt)'
}

function extractAnswerText(block: ContentBlock): string {
  if (block.type === 'question_select') {
    if (block.variant === 'true_false') {
      return `Correct: ${block.answer.correctOptionId ?? 'not set'}`
    }
    if (block.variant === 'mcq') {
      const correctLabels = block.answer.correctOptionIds
        .map((id) => {
          const opt = block.answer.options.find((o) => o.id === id)
          return opt ? opt.content.value : id
        })
        .join(', ')
      return `Correct option(s): ${correctLabels}`
    }
  }

  if (block.type === 'question_free_response') {
    const blanks = block.answer.blanks
    if (blanks) {
      const filled = blanks
        .map((blank, i) => {
          const choices = blank.choices ? ` (chosen from: ${blank.choices.join(' / ')})` : ''
          return `Blank ${i + 1}: ${blank.acceptedAnswers.join(' or ')}${choices}`
        })
        .join('; ')
      return `Fill in the blanks (each ___ in the question, in order). ${filled}`
    }
    return `Accepted answers: ${block.answer.acceptedAnswers.join(', ')}`
  }

  if (block.type === 'question_table') {
    if (block.table.solutionFill && block.table.answers) {
      const entries = Object.entries(block.table.answers)
        .map(([key, val]) => `Cell [${key}]: ${val}`)
        .join('; ')
      return `Table answers: ${entries}`
    }
    return '(table without solution fill)'
  }

  if (block.type === 'question_matching') {
    const pairs = block.correctPairs
      .map((p) => {
        const left = block.leftColumn.find((o) => o.id === p.optionId)
        const right = block.rightColumn.find((o) => o.id === p.matchId)
        const leftText = left?.content.value ?? p.optionId
        const rightText = right?.content.value ?? p.matchId
        return `${leftText} -> ${rightText}`
      })
      .join('; ')
    return `Matching pairs: ${pairs}`
  }

  if (block.type === 'question_equation' && block.mode === 'system') {
    const sources = systemSourcesOf(block)
    const analysis = sources && analyzeSystem(sources, block.systemMethod ?? null)
    const method = block.systemMethod ? `by ${block.systemMethod}` : 'by a method the student picks'
    const solution = analysis?.ok
      ? ` Solution: x = ${fractionLatex(analysis.solution.x)}, y = ${fractionLatex(analysis.solution.y)}.`
      : ''
    return `System of equations: ${block.source}; ${block.secondSource}, solved ${method}.${solution}`
  }

  if (block.type === 'question_equation') {
    const start = block.mode === 'dynamic' ? dynamicEquationOf(block) : null
    const solutions = start && solveEquation(start)
    if (solutions) {
      const xs = solutions.map((x) => `x = ${fractionLatex(x)}`).join(' or ')
      return `Equation: ${block.equation.left} = ${block.equation.right}. Solution: ${xs}`
    }
    const steps = block.steps
      .map((step) => {
        const correct = step.options.find((o) => o.id === step.correctOptionId)
        return `${correct?.label ?? step.correctOptionId} => ${step.result.left} = ${step.result.right}`
      })
      .join('; ')
    return `Equation: ${block.equation.left} = ${block.equation.right}. Steps: ${steps}`
  }

  if (block.type === 'question_algebra') {
    const analysis = analyzeAlgebra(block.source, block.technique)
    const result = analysis.ok ? ` = ${lineLatex(analysis.result, block.technique)}` : ''
    return `${ALGEBRA_TECHNIQUE_NAMES[block.technique]}: ${block.source}${result}`
  }

  if (block.type === 'question_proof') {
    const rows = block.table.rowsData
      .map((row, rowIdx) =>
        row.map((cell, colIdx) => block.table.answers[`${rowIdx}-${colIdx}`] ?? cell).join(' | '),
      )
      .join('; ')
    return `Proof (claim | reason): ${rows}`
  }

  if (
    block.type === 'question_axis' &&
    block.axis.kind === 'numberLine' &&
    block.answer?.kind === 'numberLine'
  ) {
    return numberLineAnswerKey(block.axis, block.answer)
  }

  if (block.type === 'question_axis' && block.answer?.kind === 'points') {
    return `The student marks these points on the coordinate plane: ${formatMarkPoints(block.answer.points)}`
  }

  return '(answer not extractable for this block type)'
}

function hasOptions(block: ContentBlock): boolean {
  return block.type === 'question_select' && block.variant === 'mcq'
}

function extractOptionsText(block: ContentBlock): string {
  if (block.type === 'question_select' && block.variant === 'mcq') {
    return block.answer.options.map((opt) => `[${opt.id}] ${opt.content.value}`).join(' | ')
  }
  return ''
}
