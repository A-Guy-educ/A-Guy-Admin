/**
 * Machine Translation Service (DeepL)
 *
 * Non-LLM counterpart of content-translation-service with the same response
 * shape. Strings are pulled out of the blocks, translated by DeepL with LaTeX
 * masked, and written back — the block structure never leaves this process,
 * so ids, answer keys, and layout cannot be altered.
 *
 * Identical strings are translated once, which keeps answer keys consistent
 * with the options they reference (e.g. proof dropdowns).
 */
import type { TranslationResponse } from '@/infra/llm/services/content-translation-service'
import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import type { ContentLocale } from '@/server/payload/fields/contentLocale'

import { logger } from '@/infra/utils/logger'
import { mapBlockText } from './content-block-text'
import { deeplTranslate } from './deepl-client'
import { type TextKind, containsSourceLanguageText, maskText, unmaskText } from './latex-masking'

export interface MachineTranslationInput {
  blocks: ContentBlock[]
  sourceLocale: ContentLocale
  targetLocale: ContentLocale
}

interface Segment {
  text: string
  kind: TextKind
}

const segmentKey = ({ text, kind }: Segment) => `${kind}\u0000${text}`

export async function machineTranslateContentBlocks(
  input: MachineTranslationInput,
): Promise<TranslationResponse> {
  const { blocks, sourceLocale, targetLocale } = input

  try {
    const segments: Segment[] = []
    for (const block of blocks) {
      mapBlockText(
        block,
        (text, kind) => {
          segments.push({ text, kind })
          return text
        },
        targetLocale,
      )
    }

    const translations = await translateSegments(segments, sourceLocale, targetLocale)
    const translated = blocks.map((block) =>
      mapBlockText(
        block,
        (text, kind) => translations.get(segmentKey({ text, kind })) ?? text,
        targetLocale,
      ),
    )

    logger.info(
      { blockCount: blocks.length, segmentCount: translations.size },
      '[Machine Translation] Blocks translated',
    )
    return { success: true, data: { blocks: translated } }
  } catch (error) {
    logger.error({ err: error }, '[Machine Translation] Failed')
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Machine translation failed',
    }
  }
}

/**
 * Translate plain strings (titles). Unlike the AI `translateText`, this throws
 * instead of falling back to the source text, so a missing key or exhausted
 * quota fails the request before any untranslated shells are created.
 */
export async function machineTranslateText(
  texts: string[],
  sourceLocale: ContentLocale,
  targetLocale: ContentLocale,
): Promise<string[]> {
  const segments = texts.map((text): Segment => ({ text, kind: 'text' }))
  const translations = await translateSegments(segments, sourceLocale, targetLocale)
  return segments.map((segment) => translations.get(segmentKey(segment)) ?? segment.text)
}

async function translateSegments(
  segments: Segment[],
  sourceLocale: ContentLocale,
  targetLocale: ContentLocale,
): Promise<Map<string, string>> {
  const unique = [
    ...new Map(
      segments
        .filter(({ text, kind }) => containsSourceLanguageText(text, kind, sourceLocale))
        .map((segment) => [segmentKey(segment), segment]),
    ).values(),
  ]
  if (unique.length === 0) return new Map()

  const masked = unique.map(({ text, kind }) => maskText(text, kind))
  const translated = await deeplTranslate({
    texts: masked.map((m) => m.html),
    sourceLocale,
    targetLocale,
  })

  return new Map(
    unique.map((segment, i) => [
      segmentKey(segment),
      unmaskText(translated[i], masked[i], segment.kind),
    ]),
  )
}
