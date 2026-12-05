import { describe, expect, it } from 'vitest'

import {
  containsSourceLanguageText,
  maskText,
  unmaskText,
} from '@/infra/machine-translation/latex-masking'

describe('maskText / unmaskText', () => {
  it('replaces every math delimiter style with a translate="no" placeholder', () => {
    const text = 'א $x^2$ ב \\(y\\) ג $$z$$ ד \\[w\\]'
    const masked = maskText(text, 'text')

    expect(masked.latex).toEqual(['$x^2$', '\\(y\\)', '$$z$$', '\\[w\\]'])
    expect(masked.html).toContain('<span translate="no" data-m="0">$x^2$</span>')
    expect(masked.html).toContain('<span translate="no" data-m="3">\\[w\\]</span>')
  })

  it('round-trips text unchanged when the translator returns it as-is', () => {
    const text = 'שורה 1 עם $a < b$ & עוד\nשורה 2 **מודגשת** \\(x>0\\)'
    const masked = maskText(text, 'text')

    expect(unmaskText(masked.html, masked, 'text')).toBe(text)
  })

  it('escapes markup characters and encodes newlines as <br>', () => {
    const masked = maskText('a < b\nc & d', 'text')
    expect(masked.html).toBe('a &lt; b<br>c &amp; d')
  })

  it('restores the ORIGINAL latex even if the translator rewrites placeholder content', () => {
    const masked = maskText('הזווית $\\alpha$ חדה', 'text')
    const translated = 'The angle <span translate="no" data-m="0">$\\beta$</span> is acute'

    expect(unmaskText(translated, masked, 'text')).toBe('The angle $\\alpha$ is acute')
  })

  it('keeps reordered placeholders bound to their own latex', () => {
    const masked = maskText('$a$ גדול מ-$b$', 'text')
    const translated =
      '<span translate="no" data-m="1">$b$</span> is less than <span translate="no" data-m="0">$a$</span>'

    expect(unmaskText(translated, masked, 'text')).toBe('$b$ is less than $a$')
  })

  it('throws when the translator drops a math expression', () => {
    const masked = maskText('$a$ ו-$b$', 'text')
    expect(() =>
      unmaskText('<span translate="no" data-m="0">$a$</span> and', masked, 'text'),
    ).toThrow(/math expression/)
  })

  it('does not treat an escaped dollar as a delimiter', () => {
    const masked = maskText('מחיר \\$5 ו-$x$', 'text')
    expect(masked.latex).toEqual(['$x$'])
  })

  it('leaves html markup unescaped and does not mask "$" pairs that span a tag', () => {
    const html = '<p>שלום $x$</p><p>עלות 5$</p><p>ועוד 3$</p>'
    const masked = maskText(html, 'html')

    expect(masked.latex).toEqual(['$x$'])
    expect(masked.html.startsWith('<p>שלום <span translate="no" data-m="0">$x$</span></p>')).toBe(
      true,
    )
    expect(unmaskText(masked.html, masked, 'html')).toBe(html)
  })
})

describe('containsSourceLanguageText', () => {
  it('detects Hebrew words outside math', () => {
    expect(containsSourceLanguageText('מצא את $x$', 'text', 'he')).toBe(true)
    expect(containsSourceLanguageText('$x = \\text{שלום}$', 'text', 'he')).toBe(false)
    expect(containsSourceLanguageText('42', 'text', 'he')).toBe(false)
  })

  it('ignores tags and entities in html', () => {
    expect(containsSourceLanguageText('<p class="lead">&nbsp;</p>', 'html', 'en')).toBe(false)
    expect(containsSourceLanguageText('<p>Find x</p>', 'html', 'en')).toBe(true)
  })
})
