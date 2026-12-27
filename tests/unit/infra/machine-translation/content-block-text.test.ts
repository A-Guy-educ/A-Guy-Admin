import { describe, expect, it } from 'vitest'

import type { ContentBlock } from '@/server/payload/collections/Exercises/types'
import { mapBlockText } from '@/infra/machine-translation/content-block-text'

const rt = (value: string) => ({ type: 'rich_text', format: 'md-math-v1', value, mediaIds: [] })

function collect(block: unknown): string[] {
  const seen: string[] = []
  mapBlockText(
    block as ContentBlock,
    (text, kind) => {
      seen.push(`${kind}:${text}`)
      return text
    },
    'en',
  )
  return seen
}

function upper(block: unknown): unknown {
  return mapBlockText(block as ContentBlock, (text) => `T(${text})`, 'en')
}

describe('mapBlockText', () => {
  it('visits question text, mcq options and solutions but not ids or answer keys', () => {
    const block = {
      id: 'q1',
      type: 'question_select',
      variant: 'mcq',
      selectionMode: 'single',
      prompt: rt('שאלה'),
      answer: {
        multiSelect: false,
        options: [
          { id: 'o1', content: rt('א') },
          { id: 'o2', content: rt('ב') },
        ],
        correctOptionIds: ['o1'],
      },
      hint: rt('רמז'),
    }

    expect(collect(block)).toEqual(['text:שאלה', 'text:רמז', 'text:א', 'text:ב'])
    expect(upper(block)).toMatchObject({
      id: 'q1',
      prompt: { value: 'T(שאלה)', format: 'md-math-v1' },
      answer: {
        correctOptionIds: ['o1'],
        options: [
          { id: 'o1', content: { value: 'T(א)' } },
          { id: 'o2', content: { value: 'T(ב)' } },
        ],
      },
    })
  })

  it('visits true/false labels, matching columns, and free-response answers', () => {
    expect(
      collect({
        id: 'tf',
        type: 'question_select',
        variant: 'true_false',
        prompt: rt('p'),
        options: [{ id: 'true', value: true, label: rt('נכון') }],
        answer: { correctOptionId: 'true' },
      }),
    ).toEqual(['text:p', 'text:נכון'])

    expect(
      collect({
        id: 'm',
        type: 'question_matching',
        prompt: rt('p'),
        leftColumn: [{ id: 'l', content: rt('L') }],
        rightColumn: [{ id: 'r', content: rt('R') }],
        correctPairs: [{ optionId: 'l', matchId: 'r' }],
      }),
    ).toEqual(['text:p', 'text:L', 'text:R'])

    expect(
      collect({
        id: 'f',
        type: 'question_free_response',
        prompt: rt('p'),
        answer: { acceptedAnswers: ['ארבע', '4'] },
      }),
    ).toEqual(['text:p', 'text:ארבע', 'text:4'])
  })

  it('visits proof given, table cells, answers and dropdown options', () => {
    const block = {
      id: 'pr',
      type: 'question_proof',
      prompt: rt('p'),
      given: rt('נתון'),
      table: {
        headers: ['טענה', 'נימוק'],
        rowsData: [['AB=CD', '']],
        answers: { '0-1': 'נתון' },
        options: { '0-1': ['נתון', 'הגדרה'] },
      },
    }

    expect(collect(block)).toEqual([
      'text:p',
      'text:נתון',
      'text:טענה',
      'text:נימוק',
      'text:AB=CD',
      'text:',
      'text:נתון',
      'text:נתון',
      'text:הגדרה',
    ])
  })

  it('leaves latex, media, equation steps, svg markup and graph specs untouched', () => {
    const latex = { id: 'l', type: 'latex', latex: '\\frac{1}{2}' }
    const media = { id: 'm', type: 'media', mediaId: 'abc' }
    expect(collect(latex)).toEqual([])
    expect(collect(media)).toEqual([])

    const equation = {
      id: 'e',
      type: 'question_equation',
      prompt: rt('פתור'),
      equation: { left: 'x+3', right: '5' },
      steps: [{ id: 's', options: [{ id: 'o', label: '-3' }], correctOptionId: 'o' }],
    }
    expect(collect(equation)).toEqual(['text:פתור'])

    const svg = {
      id: 's',
      type: 'svg',
      value: '<svg><text>משולש</text></svg>',
      altText: 'משולש',
      hotspots: [{ id: 'h', selector: '#a', label: 'קודקוד' }],
    }
    expect(collect(svg)).toEqual(['text:משולש', 'text:קודקוד'])

    const geometry = {
      id: 'g',
      type: 'question_geometry',
      prompt: rt('p'),
      geometry: { elements: { points: [{ id: 'A', label: 'A' }], texts: [{ text: 'גובה' }] } },
    }
    expect(collect(geometry)).toEqual(['text:p'])
  })

  it('leaves a geometry proof untranslated: point names and fact kinds pass through', () => {
    const proof = {
      givens: [{ kind: 'midpoint', m: 'M', a: 'B', b: 'C' }],
      goals: [{ kind: 'angle_measure', angle: ['A', 'M', 'B'], degrees: 40 }],
      mode: 'easy',
    }
    const block = {
      id: 'g',
      type: 'question_geometry',
      prompt: rt('הוכיחו'),
      geometry: { elements: { points: [{ name: 'A' }, { name: 'B' }, { name: 'M' }] }, proof },
    }

    expect(collect(block)).toEqual(['text:הוכיחו'])
    const result = upper(block) as { prompt: { value: string }; geometry: { proof: unknown } }
    expect(result.prompt.value).toBe('T(הוכיחו)')
    expect(result.geometry.proof).toEqual(proof)
  })

  it('does not add keys that were absent', () => {
    const block = { id: 'f', type: 'question_free_response', prompt: rt('p'), answer: {} }
    const result = upper(block) as Record<string, unknown>

    expect(Object.keys(result).sort()).toEqual(['answer', 'id', 'prompt', 'type'])
    expect(result.answer).toEqual({})
  })

  it('does not mutate the input block', () => {
    const block = { id: 'r', ...rt('שלום') }
    const snapshot = structuredClone(block)
    upper(block)
    expect(block).toEqual(snapshot)
  })

  it('translates html blocks as html and relocalizes guided explanations', () => {
    const block = {
      id: 'h',
      type: 'html',
      html: '<p>שלום</p>',
      guidedExplanation: {
        version: 'guided-explanation/v1',
        title: 'כותרת',
        direction: 'rtl',
        locale: 'he',
        scene: { svg: '<svg/>', viewBox: '0 0 1 1' },
        narrationBox: { placeholder: 'לחץ' },
        controls: { playLabel: 'נגן', resetLabel: 'אפס' },
        steps: [
          {
            id: 's1',
            narrate: { display: 'צעד', audioBase64: 'AAAA' },
            actions: [
              { op: 'setText', id: 't', text: 'טקסט' },
              { op: 'show', id: 'x' },
            ],
          },
        ],
      },
    }

    expect(collect(block)).toEqual([
      'html:<p>שלום</p>',
      'text:כותרת',
      'text:לחץ',
      'text:נגן',
      'text:אפס',
      'text:צעד',
      'text:טקסט',
    ])

    const result = upper(block) as { guidedExplanation: Record<string, unknown> }
    const step = (result.guidedExplanation.steps as Array<Record<string, unknown>>)[0]
    expect(result.guidedExplanation).toMatchObject({ locale: 'en', direction: 'ltr' })
    expect(step.narrate).toEqual({ display: 'T(צעד)' })
    expect(step.actions).toEqual([
      { op: 'setText', id: 't', text: 'T(טקסט)' },
      { op: 'show', id: 'x' },
    ])
  })
})
