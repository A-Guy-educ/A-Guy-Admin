import { afterEach, describe, expect, it, vi } from 'vitest'

import { chunkTexts, deeplTranslate } from '@/infra/machine-translation/deepl-client'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('chunkTexts', () => {
  it('splits at 50 texts per request', () => {
    const chunks = chunkTexts(Array.from({ length: 120 }, (_, i) => `t${i}`))
    expect(chunks.map((c) => c.length)).toEqual([50, 50, 20])
  })

  it('splits before a chunk exceeds the byte budget', () => {
    const big = 'א'.repeat(30_000) // 60 KB in UTF-8
    expect(chunkTexts([big, big, big]).map((c) => c.length)).toEqual([1, 1, 1])
  })

  it('returns no chunks for no texts', () => {
    expect(chunkTexts([])).toEqual([])
  })
})

describe('deeplTranslate', () => {
  it('uses the pro endpoint for non-free keys and preserves order across chunks', async () => {
    vi.stubEnv('DEEPL_API_KEY', 'pro-key')
    const fetchMock = vi.fn(async (_url: string, init: RequestInit) => {
      const { text } = JSON.parse(String(init.body)) as { text: string[] }
      return new Response(JSON.stringify({ translations: text.map((t) => ({ text: `EN:${t}` })) }))
    })
    vi.stubGlobal('fetch', fetchMock)

    const texts = Array.from({ length: 60 }, (_, i) => `t${i}`)
    const result = await deeplTranslate({ texts, sourceLocale: 'he', targetLocale: 'en' })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.deepl.com/v2/translate')
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      Authorization: 'DeepL-Auth-Key pro-key',
    })
    expect(result).toEqual(texts.map((t) => `EN:${t}`))
  })

  it('rejects a response with the wrong number of translations', async () => {
    vi.stubEnv('DEEPL_API_KEY', 'k:fx')
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ translations: [{ text: 'a' }] }))),
    )

    await expect(
      deeplTranslate({ texts: ['x', 'y'], sourceLocale: 'he', targetLocale: 'en' }),
    ).rejects.toThrow(/1 translations for 2 texts/)
  })
})
