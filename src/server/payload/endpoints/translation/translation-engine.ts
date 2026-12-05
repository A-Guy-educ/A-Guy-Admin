/**
 * Routes translation calls to the engine picked in the Translate modal:
 * - 'ai'      → Gemini (content-translation-service), honors custom prompts
 * - 'machine' → DeepL (machine-translation-service), deterministic, no prompts
 */
import type { Payload } from 'payload'

import type { ContentLocale } from '@/server/payload/fields/contentLocale'
import {
  type TranslationInput,
  type TranslationResponse,
  translateContentBlocks,
  translateText,
} from '@/infra/llm/services/content-translation-service'
import {
  machineTranslateContentBlocks,
  machineTranslateText,
} from '@/infra/machine-translation/machine-translation-service'
import type { TranslationEngine } from './translation-schema'

export function translateBlocksWithEngine(
  engine: TranslationEngine,
  input: TranslationInput,
  payload: Payload,
): Promise<TranslationResponse> {
  return engine === 'machine'
    ? machineTranslateContentBlocks(input)
    : translateContentBlocks(input, payload)
}

export function translateTextWithEngine(
  engine: TranslationEngine,
  texts: string[],
  sourceLocale: ContentLocale,
  targetLocale: ContentLocale,
  payload: Payload,
): Promise<string[]> {
  return engine === 'machine'
    ? machineTranslateText(texts, sourceLocale, targetLocale)
    : translateText(texts, sourceLocale, targetLocale, payload)
}
