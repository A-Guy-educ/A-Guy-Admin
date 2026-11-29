/**
 * DeepL REST client — the non-LLM machine translation backend.
 *
 * Texts are sent with `tag_handling: 'html'`, so callers can protect spans
 * (LaTeX, markup) with `translate="no"`. Free-tier keys (suffix ":fx") are
 * routed to api-free.deepl.com.
 */
import { z } from 'zod'

import type { ContentLocale } from '@/server/payload/fields/contentLocale'

const MAX_TEXTS_PER_REQUEST = 50
// DeepL caps a request body at 128 KiB; leave headroom for the JSON envelope.
const MAX_BYTES_PER_REQUEST = 100_000

const SOURCE_LANG: Record<ContentLocale, string> = { he: 'HE', en: 'EN' }
const TARGET_LANG: Record<ContentLocale, string> = { he: 'HE', en: 'EN-US' }

const DeepLResponseSchema = z.object({
  translations: z.array(z.object({ text: z.string() })),
})

export interface DeepLTranslateInput {
  texts: string[]
  sourceLocale: ContentLocale
  targetLocale: ContentLocale
}

export async function deeplTranslate(input: DeepLTranslateInput): Promise<string[]> {
  const apiKey = process.env.DEEPL_API_KEY
  if (!apiKey) {
    throw new Error('DEEPL_API_KEY not configured')
  }

  const results: string[] = []
  for (const chunk of chunkTexts(input.texts)) {
    results.push(...(await translateChunk(chunk, input, apiKey)))
  }
  return results
}

export function chunkTexts(texts: string[]): string[][] {
  const chunks: string[][] = []
  let current: string[] = []
  let currentBytes = 0

  for (const text of texts) {
    const bytes = Buffer.byteLength(text, 'utf8')
    const isFull =
      current.length >= MAX_TEXTS_PER_REQUEST || currentBytes + bytes > MAX_BYTES_PER_REQUEST
    if (current.length > 0 && isFull) {
      chunks.push(current)
      current = []
      currentBytes = 0
    }
    current.push(text)
    currentBytes += bytes
  }

  if (current.length > 0) chunks.push(current)
  return chunks
}

async function translateChunk(
  texts: string[],
  { sourceLocale, targetLocale }: DeepLTranslateInput,
  apiKey: string,
): Promise<string[]> {
  const host = apiKey.endsWith(':fx') ? 'api-free.deepl.com' : 'api.deepl.com'

  const response = await fetch(`https://${host}/v2/translate`, {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      text: texts,
      source_lang: SOURCE_LANG[sourceLocale],
      target_lang: TARGET_LANG[targetLocale],
      tag_handling: 'html',
    }),
  })

  if (!response.ok) {
    throw new Error(describeDeepLError(response.status, await response.text()))
  }

  const parsed = DeepLResponseSchema.parse(await response.json())
  if (parsed.translations.length !== texts.length) {
    throw new Error(
      `DeepL returned ${parsed.translations.length} translations for ${texts.length} texts`,
    )
  }
  return parsed.translations.map((t) => t.text)
}

function describeDeepLError(status: number, body: string): string {
  if (status === 403) return 'DeepL rejected the API key (check DEEPL_API_KEY)'
  if (status === 456) return 'DeepL character quota exceeded for this billing period'
  if (status === 429) return 'DeepL rate limit hit — try again in a moment'
  return `DeepL request failed (${status}): ${body.slice(0, 200)}`
}
