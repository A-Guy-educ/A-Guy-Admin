/**
 * Maps every human-readable string in an exercise content block.
 *
 * The machine-translation service runs this twice — once to collect strings,
 * once to write translations back — so both passes visit fields in the same
 * order. Structure is never visited: ids, answer keys, LaTeX blocks, equation
 * steps, SVG markup, and geometry/axis specs pass through unchanged (the same
 * rules the AI translation prompt enforces).
 */
import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import type { ContentLocale } from '@/server/payload/fields/contentLocale'

import { guidedExplanationText } from './guided-explanation-text'
import {
  type TextVisitor,
  type ValueMapper,
  each,
  field,
  pipe,
  plainText,
  richText,
  values,
} from './text-field-mappers'

export function mapBlockText(
  block: ContentBlock,
  visit: TextVisitor,
  targetLocale: ContentLocale,
): ContentBlock {
  return blockMapper(block.type, visit, targetLocale)(block) as ContentBlock
}

function blockMapper(
  type: ContentBlock['type'],
  visit: TextVisitor,
  targetLocale: ContentLocale,
): ValueMapper {
  const text = plainText(visit)
  const rich = richText(visit)
  const solutionFields = pipe(
    field('hint', rich),
    field('solution', rich),
    field('fullSolution', rich),
  )

  switch (type) {
    case 'rich_text':
      return rich
    case 'svg':
      return pipe(
        field('altText', text),
        field('caption', rich),
        field('hotspots', each(field('label', text))),
        solutionFields,
      )
    case 'html':
      return pipe(
        field('html', plainText(visit, 'html')),
        field('guidedExplanation', guidedExplanationText(visit, targetLocale)),
      )
    case 'question_multi_axis':
      return pipe(field('prompt', rich), field('graphs', each(field('label', text))))
    case 'question_select':
    case 'question_free_response':
    case 'question_table':
    case 'question_matching':
    case 'question_equation':
    case 'question_algebra':
    case 'question_proof':
    case 'question_geometry':
    case 'question_axis':
      return pipe(field('prompt', rich), field('given', rich), solutionFields, questionBody(visit))
    default:
      return (value) => value
  }
}

/** Options, answers, tables, and attachments shared across question types. */
function questionBody(visit: TextVisitor): ValueMapper {
  const text = plainText(visit)
  const rich = richText(visit)
  const contentOptions = each(field('content', rich))

  return pipe(
    // true/false labels
    field('options', each(field('label', rich))),
    // mcq options + free-response accepted answers and blanks (also geometry/axis answers)
    field(
      'answer',
      pipe(
        field('options', contentOptions),
        field('acceptedAnswers', each(text)),
        field(
          'blanks',
          each(pipe(field('acceptedAnswers', each(text)), field('choices', each(text)))),
        ),
      ),
    ),
    field('leftColumn', contentOptions),
    field('rightColumn', contentOptions),
    field(
      'table',
      pipe(
        field('headers', each(text)),
        field('rowsData', each(each(text))),
        field('answers', values(text)),
        field('options', values(each(text))),
      ),
    ),
    field('attachment', field('svg', pipe(field('altText', text), field('caption', rich)))),
  )
}
