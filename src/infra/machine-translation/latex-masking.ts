/**
 * Protects LaTeX from machine translation.
 *
 * Text is converted to DeepL-ready HTML where every math span becomes a
 * `<span translate="no" data-m="N">` placeholder. On the way back the
 * placeholders are swapped for the ORIGINAL LaTeX, so the translator can
 * never alter math — it can only move it within the sentence.
 */
import type { ContentLocale } from '@/server/payload/fields/contentLocale'

/** 'text' = md-math-v1 / plain strings; 'html' = HtmlBlock markup. */
export type TextKind = 'text' | 'html'

export interface MaskedText {
  html: string
  latex: string[]
}

// $$...$$, \[...\], \(...\), and unescaped $...$ — the md-math-v1 delimiters.
const LATEX_PATTERN =
  /\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|(?<!\\)\$(?:\\[\s\S]|[^$\\])+?\$/g
const PLACEHOLDER_SPLIT = /<span[^>]*\bdata-m="(\d+)"[^>]*>[\s\S]*?<\/span>/

const SOURCE_SCRIPT: Record<ContentLocale, RegExp> = {
  he: /[א-ת]/,
  en: /[A-Za-z]{2,}/,
}

export function maskText(text: string, kind: TextKind): MaskedText {
  const encode = kind === 'text' ? escapeHtml : (s: string) => s
  const latex: string[] = []
  let html = ''
  let cursor = 0

  for (const match of text.matchAll(LATEX_PATTERN)) {
    // In markup, a "$...$" that crosses a tag is two stray dollars, not math.
    if (kind === 'html' && match[0].includes('<')) continue
    html += encode(text.slice(cursor, match.index))
    html += `<span translate="no" data-m="${latex.length}">${encode(match[0])}</span>`
    latex.push(match[0])
    cursor = match.index + match[0].length
  }
  html += encode(text.slice(cursor))

  return { html: kind === 'text' ? html.replace(/\n/g, '<br>') : html, latex }
}

export function unmaskText(translated: string, masked: MaskedText, kind: TextKind): string {
  const parts = translated.split(PLACEHOLDER_SPLIT)
  const restoredIndexes = new Set<number>()

  const restored = parts.map((part, i) => {
    if (i % 2 === 1) {
      restoredIndexes.add(Number(part))
      return masked.latex[Number(part)] ?? ''
    }
    return kind === 'text' ? unescapeHtml(part.replace(/<br\s*\/?>/gi, '\n')) : part
  })

  const placeholderCount = (parts.length - 1) / 2
  if (placeholderCount !== masked.latex.length || restoredIndexes.size !== masked.latex.length) {
    throw new Error('Machine translation dropped or duplicated a math expression')
  }
  return restored.join('')
}

/** False for strings with no words in the source language (pure math, numbers). */
export function containsSourceLanguageText(
  text: string,
  kind: TextKind,
  sourceLocale: ContentLocale,
): boolean {
  const withoutMath = text.replace(LATEX_PATTERN, ' ')
  const visible = kind === 'html' ? withoutMath.replace(/<[^>]*>|&[#\w]+;/g, ' ') : withoutMath
  return SOURCE_SCRIPT[sourceLocale].test(visible)
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

function unescapeHtml(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&amp;/g, '&')
}
