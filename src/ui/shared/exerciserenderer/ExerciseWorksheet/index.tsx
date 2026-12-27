/**
 * ExerciseWorksheet
 *
 * Read-only, "printed worksheet" rendering of an exercise's content blocks.
 * Used by the PDF tab of DualModeLessonView so students see the same blocks
 * the Interactive tab edits — but laid out as a static document with no
 * answer inputs, no progress bar, no help system.
 *
 * Behavior per block type:
 *   - rich_text                  -> paragraph
 *   - latex                      -> rendered via LatexBlockRenderer (hideLatexBlocks prop controls visibility)
 *   - svg / media                -> figure
 *   - question_geometry          -> Hebrew label + prompt + diagram side-by-side via GraphWithPrompt
 *   - question_axis              -> Hebrew label + prompt + diagram side-by-side via GraphWithPrompt
 *   - question_multi_axis        -> prompt above/below grid of diagrams
 *   - question_select(true_false)-> Hebrew label + prompt + bulleted choice list (empty checkboxes)
 *   - question_select(mcq)       -> Hebrew label + prompt + bulleted choice list (empty radios)
 *   - question_free_response     -> Hebrew label + prompt (no answer lines — per issue #1396)
 *   - question_table             -> Hebrew label + prompt + empty table grid
 *   - question_matching          -> Hebrew label + prompt + two columns of items
 *   - question_equation          -> Hebrew label + prompt + starting equation (a system: both)
 *   - question_algebra           -> Hebrew label + prompt + starting expression
 *   - question_proof             -> Hebrew label + prompt + given + claim/reason table
 *
 * Side-by-side diagrams flip based on locale direction: text starts on the
 * reading side (left in LTR, right in RTL) and the diagram sits opposite.
 */

'use client'

import React from 'react'
import { cn } from '@/infra/utils/ui'
import { useLocale } from '@/ui/shared/providers/I18n'
import { MediaMapProvider } from '../context/MediaMapContext'
import { RichTextRenderer } from '../blocks/RichTextRenderer'
import { HtmlBlockRenderer } from '../blocks/HtmlBlockRenderer'
import { SvgRenderer } from '../blocks/SvgRenderer'
import { GeometryRenderer } from '../blocks/GeometryRenderer'
import { GeometryProofSummary } from '../blocks/GeometryRenderer/GeometryProofSummary'
import type { NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import { AxisRenderer } from '../blocks/AxisRenderer'
import { NumberLineView } from '../blocks/NumberLineRenderer'
import { GraphWithPrompt } from '../blocks/GraphWithPrompt'
import { MultiAxisRenderer } from '../blocks/MultiAxisRenderer'
import { LatexBlockRenderer } from '../blocks/LatexBlockRenderer'
import { algebraExpressionOf } from '@/infra/math/algebra/algebra_analysis'
import { lineLatex } from '@/infra/math/algebra/algebra_print'
import type { FillBlank } from '@/infra/math/blanks/blanks_match'
import { blankMarkdown } from '@/infra/math/blanks/blanks_prompt'
import { pairLatex, systemPairOf } from '@/infra/math/system/system_source'
import { getMediaUrl } from '@/infra/utils/getMediaUrl'
import { resolveViewport } from '@/infra/utils/graphics/viewport-utils'
import { HEBREW_LETTERS } from '../constants'
import type { Media } from '@/payload-types'
import type {
  ContentBlock,
  GraphLayout,
  InlineRichText,
  MediaBlock,
  PlaneAxisBlock,
  QuestionAxisBlock,
  QuestionGeometryBlock,
  QuestionFreeResponseBlock,
  QuestionMatchingBlock,
  QuestionEquationBlock,
  QuestionAlgebraBlock,
  QuestionMultiAxisBlock,
  QuestionProofBlock,
  QuestionSelectMcqBlock,
  QuestionSelectTrueFalseBlock,
  QuestionTableBlock,
  RichTextBlock,
  SvgBlock,
} from '@/server/payload/collections/Exercises/types'

interface ExerciseWorksheetProps {
  blocks: ContentBlock[]
  /** Pre-resolved media map keyed by ID. */
  mediaMap?: Record<string, Media>
  className?: string
  /**
   * When true, LaTeX blocks are hidden (returns null).
   * When false (default), LaTeX blocks are rendered via LatexBlockRenderer.
   * Set to true for backward compatibility with ExerciseRenderer which hides LaTeX.
   */
  hideLatexBlocks?: boolean
}

const EMPTY_MEDIA_MAP: Record<string, Media> = {}

export function ExerciseWorksheet({
  blocks,
  mediaMap = EMPTY_MEDIA_MAP,
  className,
  hideLatexBlocks = false,
}: ExerciseWorksheetProps) {
  const locale = useLocale()
  const isRtl = locale?.toLowerCase().startsWith('he') ?? false

  // Side-by-side layout: text on the reading-start side, diagram opposite.
  // GraphWithPrompt forces dir='ltr' on its flex container so 'textLeft' /
  // 'textRight' always describe physical position regardless of page direction.
  //   - LTR -> text on the left, diagram on the right -> 'textLeft'
  //   - RTL -> text on the right, diagram on the left -> 'textRight'
  const sideBySideLayout: GraphLayout = isRtl ? 'textRight' : 'textLeft'

  // Track question index for Hebrew letter labels (RTL only)
  let questionIndex = 0

  return (
    <MediaMapProvider value={mediaMap}>
      <div className={cn('flex flex-col gap-content-gap-lg', className)}>
        {blocks.map((block, i) => {
          const { block: renderedBlock, incremented } = renderBlockWithLabel({
            block,
            mediaMap,
            sideBySideLayout,
            isRtl,
            questionIndex,
            hideLatexBlocks,
          })
          if (incremented) questionIndex++
          return <React.Fragment key={getBlockKey(block, i)}>{renderedBlock}</React.Fragment>
        })}
      </div>
    </MediaMapProvider>
  )
}

function getBlockKey(block: ContentBlock, index: number): string {
  return 'id' in block && block.id ? block.id : `block_${index}`
}

/** Question types that receive Hebrew letter labels */
const LABELLED_QUESTION_TYPES = new Set([
  'question_select',
  'question_free_response',
  'question_table',
  'question_matching',
  'question_equation',
  'question_algebra',
  'question_proof',
  'question_geometry',
  'question_axis',
])

interface RenderBlockParams {
  block: ContentBlock
  mediaMap: Record<string, Media>
  sideBySideLayout: GraphLayout
  isRtl: boolean
  questionIndex: number
  hideLatexBlocks: boolean
}

/**
 * Renders a block and returns it with a Hebrew question label if applicable.
 * Returns { block: ReactNode, incremented: boolean } where incremented indicates
 * whether the question index was used (so the caller can increment the counter).
 */
function renderBlockWithLabel({
  block,
  mediaMap,
  sideBySideLayout,
  isRtl,
  questionIndex,
  hideLatexBlocks,
}: RenderBlockParams): { block: React.ReactNode; incremented: boolean } {
  const isLabelledQuestion = LABELLED_QUESTION_TYPES.has(block.type)

  if (isLabelledQuestion) {
    const label = isRtl
      ? `${HEBREW_LETTERS[questionIndex] || String(questionIndex + 1)}.`
      : `${questionIndex + 1}.`
    const inner = renderBlockContent({ block, mediaMap, sideBySideLayout, hideLatexBlocks })
    return {
      block: (
        <WorksheetQuestionLabel label={label} dir={isRtl ? 'rtl' : 'ltr'}>
          {inner}
        </WorksheetQuestionLabel>
      ),
      incremented: true,
    }
  }

  return {
    block: renderBlockContent({ block, mediaMap, sideBySideLayout, hideLatexBlocks }),
    incremented: false,
  }
}

/** Renders the content of a single block (no label) */
function renderBlockContent({
  block,
  mediaMap,
  sideBySideLayout,
  hideLatexBlocks,
}: Omit<RenderBlockParams, 'isRtl' | 'questionIndex'>): React.ReactNode {
  if (block.type === 'latex') {
    if (hideLatexBlocks) return null
    return (
      <LatexBlockRenderer
        block={block as import('@/server/payload/collections/Exercises/types').LatexBlock}
      />
    )
  }

  if (block.type === 'rich_text') {
    return (
      <div className="prose prose-slate dark:prose-invert max-w-none text-foreground leading-relaxed">
        <RichTextRenderer block={block as RichTextBlock} />
      </div>
    )
  }

  if (block.type === 'html') {
    return (
      <div className="prose prose-slate dark:prose-invert max-w-none text-foreground leading-relaxed">
        <HtmlBlockRenderer block={block} />
      </div>
    )
  }

  if (block.type === 'svg') {
    const svgBlock = block as SvgBlock
    return (
      <figure className="my-2 flex justify-center">
        <SvgRenderer block={svgBlock} displaySize={svgBlock.displaySize} />
      </figure>
    )
  }

  if (block.type === 'media') {
    return <WorksheetMedia block={block as MediaBlock} mediaMap={mediaMap} />
  }

  if (block.type === 'question_geometry') {
    const b = block as QuestionGeometryBlock
    const { canvas } = b.geometry
    // Guard against zero/invalid dimensions
    const aspectRatio =
      canvas?.width && canvas?.height && canvas.height > 0
        ? canvas.width / canvas.height
        : undefined
    const layout = pickGraphLayout(b.layout, sideBySideLayout, aspectRatio)
    return (
      <GraphWithPrompt
        blockId={b.id}
        layout={layout}
        prompt={b.prompt}
        worksheetLayout={{ sideContentAspectRatio: aspectRatio, proportions: '50-50' }}
      >
        <div className="my-4 rounded-xl border bg-card p-card-padding-sm">
          <GeometryRenderer blockId={b.id} spec={b.geometry} displaySize={b.displaySize} />
          <GeometryProofSummary proof={b.geometry.proof} />
        </div>
      </GraphWithPrompt>
    )
  }

  if (block.type === 'question_axis' && (block as QuestionAxisBlock).axis.kind === 'numberLine') {
    const b = block as QuestionAxisBlock & { axis: NumberLineSpecV1 }
    // Empty boxes under the ticks to fill in; the numbers to place are in the prompt.
    const boxes = b.answer?.kind === 'numberLine' ? b.answer.blanks : undefined
    return (
      <GraphWithPrompt
        blockId={b.id}
        layout={b.layout === 'textBelow' ? 'textBelow' : 'textAbove'}
        prompt={b.prompt}
      >
        <NumberLineView spec={b.axis} boxes={boxes} />
      </GraphWithPrompt>
    )
  }

  if (block.type === 'question_axis') {
    const b = block as PlaneAxisBlock
    // Derive the axis aspect from the same inputs AxisRenderer uses to size
    // its board — viewport + proportion — so the worksheet slot matches the
    // rendered board width/height instead of leaving whitespace beside it.
    // Previously hardcoded to 1.5 to match a now-gone 600×400 default; new
    // AxisRenderer defaults to 1:1 and honors spec.proportion.
    const axisAspectRatio = (() => {
      try {
        const vp = resolveViewport(b.axis)
        const xRange = vp.xMax - vp.xMin
        const yRange = vp.yMax - vp.yMin
        if (xRange <= 0 || yRange <= 0) return 1
        return (xRange * (b.axis.proportion ?? 1)) / yRange
      } catch {
        return 1
      }
    })()
    const layout = pickGraphLayout(b.layout, sideBySideLayout, axisAspectRatio)
    return (
      <GraphWithPrompt
        blockId={b.id}
        layout={layout}
        prompt={b.prompt}
        worksheetLayout={{ sideContentAspectRatio: axisAspectRatio, proportions: '50-50' }}
      >
        <div className="my-4 rounded-xl border bg-card p-card-padding-sm">
          <AxisRenderer blockId={b.id} spec={b.axis} displaySize={b.displaySize} />
        </div>
      </GraphWithPrompt>
    )
  }

  if (block.type === 'question_multi_axis') {
    const b = block as QuestionMultiAxisBlock
    return (
      <MultiAxisRenderer
        blockId={b.id}
        graphs={b.graphs}
        prompt={b.prompt}
        textPosition={b.textPosition ?? 'above'}
        columnsPerRow={b.columnsPerRow}
      />
    )
  }

  if (block.type === 'question_select') {
    if (block.variant === 'true_false') {
      return <WorksheetTrueFalse block={block as QuestionSelectTrueFalseBlock} />
    }
    return <WorksheetMcq block={block as QuestionSelectMcqBlock} />
  }

  if (block.type === 'question_free_response') {
    return <WorksheetFreeResponse block={block as QuestionFreeResponseBlock} />
  }

  if (block.type === 'question_table') {
    return <WorksheetTable block={block as QuestionTableBlock} />
  }

  if (block.type === 'question_matching') {
    return <WorksheetMatching block={block as QuestionMatchingBlock} />
  }

  if (block.type === 'question_equation') {
    return <WorksheetEquation block={block as QuestionEquationBlock} />
  }

  if (block.type === 'question_algebra') {
    return <WorksheetAlgebra block={block as QuestionAlgebraBlock} />
  }

  if (block.type === 'question_proof') {
    return <WorksheetProof block={block as QuestionProofBlock} />
  }

  return null
}

interface WorksheetQuestionLabelProps {
  label: string
  dir: 'ltr' | 'rtl'
  children?: React.ReactNode
}

function WorksheetQuestionLabel({ label, dir, children }: WorksheetQuestionLabelProps) {
  // The flex container inherits dir from the page (rtl in Hebrew), which already
  // reverses visual order of children. Don't add flex-row-reverse — that would
  // cancel the RTL reversal and put the badge on the wrong side.
  // DOM order is [badge, children]:
  //   - LTR: badge on the left, children on the right
  //   - RTL: badge on the right, children on the left (inherited dir flips it)
  // dir is intentionally NOT set on the wrapper — that lets the document's
  // inherited dir drive visual reversal, and avoids shadowing inner
  // GraphWithPrompt containers that downstream tests query by [dir="ltr"].
  return (
    <div
      className={cn(
        'w-full flex items-start justify-start gap-content-gap-xs',
        dir === 'rtl' ? 'text-right' : 'text-left',
      )}
    >
      <div className="w-7 h-7 rounded-lg flex items-center justify-center bg-primary/10 border border-primary/20 shrink-0">
        <span className="font-extrabold text-body-sm text-primary">{label}</span>
      </div>
      {/* flex-1 + min-w-0 makes children fill the remaining row width so the
          inner GraphWithPrompt 50/50 split lands on real pixels instead of
          collapsing to natural content width. */}
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  )
}

/**
 * 3/5 wrap rule: side content stacks below the prompt only when it is
 * wider than 5:3 (aspect ratio > 5/3 ≈ 1.667). Square or portrait content
 * stays side-by-side. The default 600×400 canvas (1.5) is intentionally
 * below the threshold so the common case is side-by-side.
 */
const WRAP_ASPECT_THRESHOLD = 5 / 3

function pickGraphLayout(
  stored: GraphLayout | undefined,
  fallback: GraphLayout,
  aspectRatio?: number,
): GraphLayout {
  // Honour the author's explicit vertical choice as-is.
  if (stored === 'textAbove' || stored === 'textBelow') return stored

  const shouldWrap = aspectRatio !== undefined && aspectRatio > WRAP_ASPECT_THRESHOLD

  if (stored === 'textLeft') {
    return shouldWrap ? 'textBelow' : 'textLeft'
  }
  if (stored === 'textRight') {
    return shouldWrap ? 'textAbove' : 'textRight'
  }

  // No stored layout — use locale fallback, applying the wrap rule
  if (shouldWrap) {
    return fallback === 'textLeft' ? 'textBelow' : 'textAbove'
  }
  return fallback
}

function PromptText({ prompt }: { prompt: InlineRichText | undefined }) {
  if (!prompt || !prompt.value || !prompt.value.trim()) return null
  const block: RichTextBlock = {
    id: 'prompt',
    type: 'rich_text',
    format: prompt.format,
    value: prompt.value,
    mediaIds: prompt.mediaIds ?? [],
  }
  return (
    <div className="prose prose-slate dark:prose-invert max-w-none text-foreground leading-relaxed">
      <RichTextRenderer block={block} />
    </div>
  )
}

function ChoiceLabel({ content }: { content: InlineRichText }) {
  const block: RichTextBlock = {
    id: 'choice',
    type: 'rich_text',
    format: content.format,
    value: content.value,
    mediaIds: content.mediaIds ?? [],
  }
  return (
    <div className="prose prose-slate dark:prose-invert max-w-none flex-1 text-foreground leading-relaxed prose-p:my-0">
      <RichTextRenderer block={block} />
    </div>
  )
}

function WorksheetTrueFalse({ block }: { block: QuestionSelectTrueFalseBlock }) {
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <PromptText prompt={block.prompt} />
      <ul className="flex flex-col gap-1.5 ps-6 list-none">
        {block.options.map((opt) => (
          <li key={opt.id} className="flex items-start gap-content-gap-xs">
            <span
              aria-hidden
              className="mt-1 inline-block h-3.5 w-3.5 flex-shrink-0 rounded-sm border border-foreground/60"
            />
            <ChoiceLabel content={opt.label} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function WorksheetMcq({ block }: { block: QuestionSelectMcqBlock }) {
  const isMulti = block.selectionMode === 'multiple'
  return (
    <div className="flex flex-col gap-content-gap-xs">
      <PromptText prompt={block.prompt} />
      <ul className="flex flex-col gap-1.5 ps-6 list-none">
        {block.answer.options.map((opt) => (
          <li key={opt.id} className="flex items-start gap-content-gap-xs">
            <span
              aria-hidden
              className={cn(
                'mt-1 inline-block h-3.5 w-3.5 flex-shrink-0 border border-foreground/60',
                isMulti ? 'rounded-sm' : 'rounded-full',
              )}
            />
            <ChoiceLabel content={opt.content} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A blank on paper: a line, with its choices after it when it has some. */
const printedBlank = (blank: FillBlank | undefined) => {
  const line = String.raw`\_\_\_\_\_\_`
  return blank?.choices ? `${line} (${blank.choices.join(' / ')})` : line
}

function WorksheetFreeResponse({ block }: { block: QuestionFreeResponseBlock }) {
  const blanks = block.answer.blanks
  const prompt = blanks
    ? {
        ...block.prompt,
        value: blankMarkdown(block.prompt.value, (index) => printedBlank(blanks[index])),
      }
    : block.prompt
  return (
    <div className="flex flex-col gap-3">
      <PromptText prompt={prompt} />
      {/* Answer lines removed per issue #1396 — solutions appear in a collected section at the end of the document */}
    </div>
  )
}

function WorksheetEquation({ block }: { block: QuestionEquationBlock }) {
  const { left, right } = block.equation
  // A system prints both equations under one brace.
  const pair = block.mode === 'system' ? systemPairOf(block) : null
  return (
    <div className="flex flex-col gap-3">
      <PromptText prompt={block.prompt} />
      <LatexBlockRenderer
        block={{
          id: block.id,
          type: 'latex',
          latex: pair ? pairLatex(pair, false) : `${left} = ${right}`,
          renderMode: 'block',
        }}
      />
    </div>
  )
}

function WorksheetAlgebra({ block }: { block: QuestionAlgebraBlock }) {
  const start = algebraExpressionOf(block)
  return (
    <div className="flex flex-col gap-3">
      <PromptText prompt={block.prompt} />
      <LatexBlockRenderer
        block={{
          id: block.id,
          type: 'latex',
          latex: start ? lineLatex(start, block.technique) : block.source,
          renderMode: 'block',
        }}
      />
    </div>
  )
}

// Blank cells print their options so the student can circle one
function WorksheetProof({ block }: { block: QuestionProofBlock }) {
  const { headers, rowsData, options } = block.table
  const cellText = (value: string): InlineRichText => ({
    type: 'rich_text',
    format: 'md-math-v1',
    value,
    mediaIds: [],
  })
  return (
    <div className="flex flex-col gap-3">
      <PromptText prompt={block.prompt} />
      <PromptText prompt={block.given} />
      <table className="w-full table-fixed border-collapse text-body-sm">
        <thead>
          <tr>
            {headers.map((h, i) => (
              <th
                key={i}
                className="border border-foreground/40 px-3 py-2 bg-muted font-semibold text-start"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rowsData.map((row, ri) => (
            <tr key={ri}>
              {row.map((cell, ci) => {
                const cellOptions = options[`${ri}-${ci}`]
                const value = cell === '' && cellOptions ? cellOptions.join(' / ') : cell
                return (
                  <td key={ci} className="border border-foreground/40 px-3 py-2 text-start">
                    <PromptText prompt={cellText(value)} />
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const ALIGN_CLASS: Record<'left' | 'center' | 'right', string> = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
}

function WorksheetTable({ block }: { block: QuestionTableBlock }) {
  const { headers, rowsData, showBorders, showHeader, columnAlignment } = block.table
  const alignClass = (i: number) => ALIGN_CLASS[columnAlignment?.[i] ?? 'left']
  const cellBase = showBorders ? 'border border-foreground/40 px-3 py-2' : 'px-3 py-2'

  // 3/5 wrap heuristic for tables: column count as proxy for aspect ratio.
  // <= 4 columns -> table is narrow enough to fit side-by-side at 40% / 25rem cap.
  // > 4 columns -> table too wide -> stack vertically.
  const isNarrowTable = headers.length <= 4

  // Always use LTR for the layout container so side-by-side is consistent.
  const dir: 'ltr' | 'rtl' = 'ltr'

  return (
    <div className="flex flex-col gap-content-gap-xs">
      {isNarrowTable ? (
        // Side-by-side: 60/40, mobile stacks prompt-first
        <div className="flex flex-col sm:flex-row gap-content-gap" dir={dir}>
          {/* Prompt first on mobile (sm:order-first), full width on mobile */}
          <div className="flex-[3] sm:order-first min-h-[60px]">
            <PromptText prompt={block.prompt} />
          </div>
          {/* Table on the right (mobile: full width below) */}
          <div className="flex-[2] max-w-[25rem]">
            <table className="w-full table-fixed border-collapse text-body-sm">
              {showHeader && headers.length > 0 && (
                <thead>
                  <tr>
                    {headers.map((h, i) => (
                      <th key={i} className={cn(cellBase, 'bg-muted font-semibold', alignClass(i))}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
              )}
              <tbody>
                {rowsData.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci} className={cn(cellBase, alignClass(ci))}>
                        {cell || ' '}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        // Stacked: prompt above, table below
        <div className="flex flex-col gap-content-gap-xs">
          <PromptText prompt={block.prompt} />
          <table className="w-full table-fixed border-collapse text-body-sm">
            {showHeader && headers.length > 0 && (
              <thead>
                <tr>
                  {headers.map((h, i) => (
                    <th key={i} className={cn(cellBase, 'bg-muted font-semibold', alignClass(i))}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {rowsData.map((row, ri) => (
                <tr key={ri}>
                  {row.map((cell, ci) => (
                    <td key={ci} className={cn(cellBase, alignClass(ci))}>
                      {cell || ' '}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function WorksheetMatching({ block }: { block: QuestionMatchingBlock }) {
  return (
    <div className="flex flex-col gap-3">
      <PromptText prompt={block.prompt} />
      <div className="grid grid-cols-2 gap-x-8 gap-y-2">
        <ul className="flex flex-col gap-1.5 list-none">
          {block.leftColumn.map((opt) => (
            <li key={opt.id} className="rounded border border-foreground/30 px-3 py-2">
              <ChoiceLabel content={opt.content} />
            </li>
          ))}
        </ul>
        <ul className="flex flex-col gap-1.5 list-none">
          {block.rightColumn.map((opt) => (
            <li key={opt.id} className="rounded border border-foreground/30 px-3 py-2">
              <ChoiceLabel content={opt.content} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function WorksheetMedia({
  block,
  mediaMap,
}: {
  block: MediaBlock
  mediaMap: Record<string, Media>
}) {
  const media = mediaMap[block.mediaId]
  if (!media) return null
  const isVideo = media.mimeType?.startsWith('video/')
  if (isVideo) {
    // PDF view stays static — render a placeholder that says "Video".
    return (
      <figure className="my-2 rounded-md border border-dashed border-foreground/40 px-4 py-3 text-center text-body-sm text-muted-foreground">
        🎬 {media.filename ?? 'Video'}
      </figure>
    )
  }
  const src = getMediaUrl(media.url)
  return (
    <figure className="my-2 flex justify-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={media.alt || media.filename || ''}
        className="max-h-96 w-auto max-w-full object-contain"
      />
    </figure>
  )
}
