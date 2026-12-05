/**
 * Maps the human-readable strings of a GuidedExplanationV1 payload.
 *
 * The scene SVG is left alone (same rule as SVG blocks). Pre-baked narration
 * audio is dropped because it speaks the source language; the renderer falls
 * back to live TTS of the translated text.
 */
import type { ContentLocale } from '@/server/payload/fields/contentLocale'

import {
  type TextVisitor,
  type ValueMapper,
  each,
  field,
  isObject,
  omit,
  pipe,
  plainText,
} from './text-field-mappers'

export function guidedExplanationText(
  visit: TextVisitor,
  targetLocale: ContentLocale,
): ValueMapper {
  const text = plainText(visit)

  const action: ValueMapper = (value) =>
    isObject(value) && value.op === 'setText' ? field('text', text)(value) : value

  const step = pipe(
    field('title', text),
    field('narrate', pipe(field('display', text), field('speech', text), omit('audioBase64'))),
    field('actions', each(action)),
  )

  const relocalize: ValueMapper = (value) =>
    isObject(value)
      ? { ...value, locale: targetLocale, direction: targetLocale === 'he' ? 'rtl' : 'ltr' }
      : value

  return pipe(
    field('title', text),
    field('subtitle', text),
    field(
      'proofTable',
      pipe(
        field('columns', each(text)),
        field('rows', each(pipe(field('claim', text), field('reason', text)))),
      ),
    ),
    field('narrationBox', field('placeholder', text)),
    field(
      'controls',
      pipe(
        field('playLabel', text),
        field('resetLabel', text),
        field('pauseLabel', text),
        field('resumeLabel', text),
      ),
    ),
    field('steps', each(step)),
    relocalize,
  )
}
