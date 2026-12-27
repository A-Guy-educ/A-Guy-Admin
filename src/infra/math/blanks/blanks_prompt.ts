/**
 * Blanks in a fill-in prompt: every ___ (three or more underscores) is one
 * blank, numbered in reading order. Inside a formula ($5 + ___ = 12$) a blank
 * splits the formula, so the student's box sits between its two halves.
 */

export type PromptPart =
  | { kind: 'text'; value: string }
  | { kind: 'math'; value: string; display: boolean }
  | { kind: 'blank'; index: number; at: number }

export interface BlankPrompt {
  parts: PromptPart[]
  /** Blanks a formula cannot be split at: inside { }, such as in a fraction or a root. */
  nested: number[]
}

interface Segment {
  math: '' | '$' | '$$'
  value: string
  at: number
}

/** Where a formula opened at `from` closes, or -1. Escaped characters such as \$ are skipped. */
function closingMark(source: string, from: number, mark: string): number {
  for (let i = from; i < source.length; i++) {
    if (source[i] === '\\') i++
    else if (source.startsWith(mark, i)) return i
  }
  return -1
}

/** The prompt as text and $…$ / $$…$$ formulas. An unclosed $ stays text, as markdown shows it. */
function segments(source: string): Segment[] {
  const out: Segment[] = []
  let textStart = 0
  let i = 0
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2
      continue
    }
    if (source[i] !== '$') {
      i++
      continue
    }
    const mark = source.startsWith('$$', i) ? '$$' : '$'
    const close = closingMark(source, i + mark.length, mark)
    if (close < 0) {
      i += mark.length
      continue
    }
    out.push({ math: '', value: source.slice(textStart, i), at: textStart })
    out.push({ math: mark, value: source.slice(i + mark.length, close), at: i + mark.length })
    i = close + mark.length
    textStart = i
  }
  out.push({ math: '', value: source.slice(textStart), at: textStart })
  return out.filter((s) => s.value !== '')
}

/** Unescaped runs of three or more underscores, by offset. */
function blankRuns(value: string): Array<{ at: number; end: number }> {
  return [...value.matchAll(/_{3,}/g)].flatMap((match) => {
    const at = value[match.index - 1] === '\\' ? match.index + 1 : match.index
    const end = match.index + match[0].length
    return end - at >= 3 ? [{ at, end }] : []
  })
}

/** The { } depth at each offset of a formula; escaped braces don't count. */
function braceDepths(value: string): number[] {
  const depths: number[] = []
  let depth = 0
  for (let i = 0; i < value.length; i++) {
    depths.push(depth)
    if (value[i] === '\\') {
      depths.push(depth)
      i++
    } else if (value[i] === '{') depth++
    else if (value[i] === '}') depth = Math.max(0, depth - 1)
  }
  return depths
}

export function parseBlankPrompt(source: string): BlankPrompt {
  const parts: PromptPart[] = []
  const nested: number[] = []
  let index = 0
  for (const segment of segments(source)) {
    const runs = blankRuns(segment.value)
    const depths = segment.math ? braceDepths(segment.value) : []
    // A formula with a blank in it is cut into inline pieces around the blank.
    const display = segment.math === '$$' && !runs.length
    const piece = (value: string) => {
      if (!segment.math) {
        if (value) parts.push({ kind: 'text', value })
      } else if (value.trim()) parts.push({ kind: 'math', value: value.trim(), display })
    }
    let from = 0
    for (const run of runs) {
      piece(segment.value.slice(from, run.at))
      if (depths[run.at]) nested.push(index)
      parts.push({ kind: 'blank', index: index++, at: segment.at + run.at })
      from = run.end
    }
    piece(segment.value.slice(from))
  }
  return { parts, nested }
}

export const countBlanks = (source: string) =>
  parseBlankPrompt(source).parts.filter((p) => p.kind === 'blank').length

/** The prompt as markdown, with each blank replaced by slot(index). */
export function blankMarkdown(source: string, slot: (index: number) => string): string {
  return parseBlankPrompt(source)
    .parts.map((part) => {
      if (part.kind === 'text') return part.value
      if (part.kind === 'blank') return slot(part.index)
      return part.display ? `$$${part.value}$$` : `$${part.value}$`
    })
    .join('')
}

/** The prompt for print and for AI context: each blank as a numbered line. */
export const promptWithLines = (source: string) =>
  blankMarkdown(source, (index) => `\\_\\_\\_\\_(${index + 1})`)

/** A short stretch of the prompt around each blank, to tell the blanks apart in the editor. */
export function blankContexts(source: string, reach = 24): string[] {
  return parseBlankPrompt(source)
    .parts.flatMap((part) => (part.kind === 'blank' ? [part.at] : []))
    .map((at) => {
      const before = source.slice(Math.max(0, at - reach), at)
      const after = source.slice(at).replace(/^_+/, '').slice(0, reach)
      const shorten = (text: string) => text.replace(/_{3,}/g, '…')
      return `${shorten(before)}___${shorten(after)}`.replace(/\s+/g, ' ').trim()
    })
}
