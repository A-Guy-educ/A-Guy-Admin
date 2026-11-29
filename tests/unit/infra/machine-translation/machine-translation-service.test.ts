import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import {
  machineTranslateContentBlocks,
  machineTranslateText,
} from '@/infra/machine-translation/machine-translation-service'

vi.mock('@/infra/utils/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}))

const DICTIONARY: Record<string, string> = {
  פתור: 'Solve',
  את: 'the',
  המשוואה: 'equation',
  נתון: 'Given',
  הגדרה: 'Definition',
  טענה: 'Claim',
  כותרת: 'Title',
}

/** Fake DeepL: word-by-word dictionary, leaves markup (and so placeholders) alone. */
function fakeDeepL(texts: string[]): string[] {
  return texts.map((t) => t.replace(/[א-ת]+/g, (word) => DICTIONARY[word] ?? '?'))
}

const fetchMock = vi.fn()

beforeEach(() => {
  vi.stubEnv('DEEPL_API_KEY', 'test-key:fx')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockImplementation(async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { text: string[] }
    return new Response(
      JSON.stringify({ translations: fakeDeepL(body.text).map((text) => ({ text })) }),
    )
  })
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const rt = (value: string) => ({ type: 'rich_text', format: 'md-math-v1', value, mediaIds: [] })

function sentTexts(): string[] {
  return fetchMock.mock.calls.flatMap(([, init]) => JSON.parse(init.body).text as string[])
}

describe('machineTranslateContentBlocks', () => {
  it('translates text, preserves latex and structure', async () => {
    const blocks = [
      { id: 'b1', ...rt('פתור את המשוואה $2x+3=7$\nנתון') },
      { id: 'l1', type: 'latex', latex: '\\frac{1}{2}' },
    ] as unknown as ContentBlock[]

    const result = await machineTranslateContentBlocks({
      blocks,
      sourceLocale: 'he',
      targetLocale: 'en',
    })

    expect(result).toEqual({
      success: true,
      data: {
        blocks: [
          { id: 'b1', ...rt('Solve the equation $2x+3=7$\nGiven') },
          { id: 'l1', type: 'latex', latex: '\\frac{1}{2}' },
        ],
      },
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api-free.deepl.com/v2/translate')
    expect(JSON.parse(init.body)).toMatchObject({
      source_lang: 'HE',
      target_lang: 'EN-US',
      tag_handling: 'html',
    })
  })

  it('sends each unique string once and skips strings with no source-language words', async () => {
    const blocks = [
      {
        id: 'pr',
        type: 'question_proof',
        prompt: rt('טענה'),
        table: {
          headers: ['טענה', 'נימוק'],
          rowsData: [['AB=CD', '']],
          answers: { '0-1': 'נתון' },
          options: { '0-1': ['נתון', 'הגדרה'] },
        },
      },
    ] as unknown as ContentBlock[]

    const result = await machineTranslateContentBlocks({
      blocks,
      sourceLocale: 'he',
      targetLocale: 'en',
    })

    expect(sentTexts().sort()).toEqual(['הגדרה', 'טענה', 'נימוק', 'נתון'].sort())
    const table = (result.data?.blocks[0] as unknown as { table: Record<string, unknown> }).table
    expect(table.answers).toEqual({ '0-1': 'Given' })
    expect(table.options).toEqual({ '0-1': ['Given', 'Definition'] })
    expect(table.rowsData).toEqual([['AB=CD', '']])
  })

  it('makes no request when nothing needs translating', async () => {
    const blocks = [{ id: 'b', ...rt('$x^2$') }] as unknown as ContentBlock[]
    const result = await machineTranslateContentBlocks({
      blocks,
      sourceLocale: 'he',
      targetLocale: 'en',
    })

    expect(result.success).toBe(true)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns a readable error when the quota is exhausted', async () => {
    fetchMock.mockResolvedValueOnce(new Response('quota', { status: 456 }))
    const blocks = [{ id: 'b', ...rt('פתור') }] as unknown as ContentBlock[]

    const result = await machineTranslateContentBlocks({
      blocks,
      sourceLocale: 'he',
      targetLocale: 'en',
    })

    expect(result).toEqual({ success: false, error: expect.stringMatching(/quota exceeded/) })
  })

  it('fails when DEEPL_API_KEY is missing', async () => {
    vi.stubEnv('DEEPL_API_KEY', '')
    const blocks = [{ id: 'b', ...rt('פתור') }] as unknown as ContentBlock[]

    const result = await machineTranslateContentBlocks({
      blocks,
      sourceLocale: 'he',
      targetLocale: 'en',
    })

    expect(result).toEqual({ success: false, error: 'DEEPL_API_KEY not configured' })
  })
})

describe('machineTranslateText', () => {
  it('translates titles in order and keeps untranslatable ones', async () => {
    await expect(machineTranslateText(['כותרת', '101', 'כותרת'], 'he', 'en')).resolves.toEqual([
      'Title',
      '101',
      'Title',
    ])
  })

  it('throws instead of silently returning source text', async () => {
    fetchMock.mockResolvedValueOnce(new Response('bad key', { status: 403 }))
    await expect(machineTranslateText(['כותרת'], 'he', 'en')).rejects.toThrow(/API key/)
  })
})
