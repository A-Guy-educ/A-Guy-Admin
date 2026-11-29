/**
 * Split typed math into tokens. Understands MathLive LaTeX commands and the
 * plain-text spellings of the same symbols.
 */
export class EquationParseError extends Error {}

export type Token =
  | { t: 'num'; text: string }
  | { t: 'x' }
  | { t: 'op'; v: '+' | '-' | '*' | '/' | '^' | '=' }
  | { t: 'open' }
  | { t: 'close' }
  | { t: 'frac' }
  | { t: 'sqrt' }

const OPS: Record<string, '+' | '-' | '*' | '/' | '^' | '='> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '–': '-',
  '*': '*',
  '·': '*',
  '⋅': '*',
  '×': '*',
  '/': '/',
  '÷': '/',
  ':': '/',
  '^': '^',
  '=': '=',
}

const COMMANDS: Record<string, Token | null> = {
  left: null,
  right: null,
  mleft: null,
  mright: null,
  cdot: { t: 'op', v: '*' },
  times: { t: 'op', v: '*' },
  div: { t: 'op', v: '/' },
  frac: { t: 'frac' },
  dfrac: { t: 'frac' },
  tfrac: { t: 'frac' },
  sqrt: { t: 'sqrt' },
}

export function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const c = source[i]
    if (/\s|~/.test(c)) i++
    else if (c === '\\' && /[,;:! ]/.test(source[i + 1] ?? '')) i += 2
    else if (c === '\\') {
      const name = /^[a-zA-Z]+/.exec(source.slice(i + 1))?.[0] ?? ''
      if (!(name in COMMANDS)) throw new EquationParseError(`Unsupported command \\${name}`)
      const token = COMMANDS[name]
      if (token) tokens.push(token)
      i += name.length + 1
    } else if (/[0-9.]/.test(c)) {
      const text = /^[0-9.]+/.exec(source.slice(i))![0]
      if ((text.match(/\./g) ?? []).length > 1) throw new EquationParseError(`Bad number ${text}`)
      tokens.push({ t: 'num', text })
      i += text.length
    } else if (c === 'x' || c === 'X') {
      tokens.push({ t: 'x' })
      i++
    } else if (source.startsWith('sqrt', i) || c === '√') {
      tokens.push({ t: 'sqrt' })
      i += c === '√' ? 1 : 4
    } else if (c in OPS) {
      tokens.push({ t: 'op', v: OPS[c] })
      i++
    } else if ('([{'.includes(c)) {
      tokens.push({ t: 'open' })
      i++
    } else if (')]}'.includes(c)) {
      tokens.push({ t: 'close' })
      i++
    } else {
      throw new EquationParseError(`Unexpected "${c}" (use x as the unknown)`)
    }
  }
  return tokens
}
