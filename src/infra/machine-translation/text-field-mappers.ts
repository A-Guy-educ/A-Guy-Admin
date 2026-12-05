/**
 * Small immutable mappers for walking loosely-typed content JSON.
 *
 * Stored content can predate the current block types, so every mapper
 * checks shapes at runtime and returns its input untouched when the field
 * is absent or malformed — it never adds keys that weren't there.
 */
import type { TextKind } from './latex-masking'

export type TextVisitor = (text: string, kind: TextKind) => string
export type ValueMapper = (value: unknown) => unknown

type JsonObject = Record<string, unknown>

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Maps `obj[key]` only when the key exists. */
export function field(key: string, map: ValueMapper): ValueMapper {
  return (value) => (isObject(value) && key in value ? { ...value, [key]: map(value[key]) } : value)
}

export function each(map: ValueMapper): ValueMapper {
  return (value) => (Array.isArray(value) ? value.map(map) : value)
}

/** Maps every value of a record (e.g. table answers keyed by "row-col"). */
export function values(map: ValueMapper): ValueMapper {
  return (value) =>
    isObject(value) ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, map(v)])) : value
}

export function pipe(...maps: ValueMapper[]): ValueMapper {
  return (value) => maps.reduce((acc, map) => map(acc), value)
}

export function plainText(visit: TextVisitor, kind: TextKind = 'text'): ValueMapper {
  return (value) => (typeof value === 'string' ? visit(value, kind) : value)
}

/** InlineRichText / RichTextBlock: `{ type: 'rich_text', value }`. */
export function richText(visit: TextVisitor): ValueMapper {
  return field('value', plainText(visit))
}

export function omit(key: string): ValueMapper {
  return (value) => {
    if (!isObject(value) || !(key in value)) return value
    const { [key]: _omitted, ...rest } = value
    return rest
  }
}
