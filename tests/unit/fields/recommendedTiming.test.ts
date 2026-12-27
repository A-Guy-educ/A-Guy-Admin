/**
 * @fileType unit-test
 * @domain fields
 * @pattern recommended-timing-field
 * @ai-summary Tests the lesson recommendedTiming group: weekIndex computation and month/week pairing validation
 */
import type { Field, FieldHook } from 'payload'
import { describe, expect, it } from 'vitest'

import {
  computeRecommendedWeekIndex,
  pickRecommendedTiming,
} from '@/server/constants/recommended-timing'
import {
  RECOMMENDED_TIMING_MONTH_MISSING,
  RECOMMENDED_TIMING_WEEK_MISSING,
  recommendedTimingField,
  validateRecommendedMonth,
  validateRecommendedWeek,
} from '@/server/payload/fields/recommendedTiming'

type InspectableField = {
  name?: string
  type?: string
  index?: boolean
  required?: boolean
  defaultValue?: unknown
  options?: Array<{ label: string; value: string }>
  fields?: Field[]
  admin?: { readOnly?: boolean }
  hooks?: { beforeChange?: FieldHook[] }
}

const subField = (name: string): InspectableField => {
  const walk = (fields: Field[]): InspectableField | undefined => {
    for (const field of fields as InspectableField[]) {
      if (field.name === name) return field
      const nested = field.fields ? walk(field.fields) : undefined
      if (nested) return nested
    }
    return undefined
  }
  const found = walk((recommendedTimingField as InspectableField).fields ?? [])
  expect(found).toBeDefined()
  return found as InspectableField
}

/** Minimal validate args: the field's own options + sibling values + Payload's `t`. */
const validateArgs = (name: 'month' | 'week', siblingData: Record<string, unknown>) =>
  ({
    ...subField(name),
    siblingData,
    req: { t: (key: string) => key },
  }) as unknown as Parameters<typeof validateRecommendedMonth>[1]

describe('computeRecommendedWeekIndex', () => {
  it.each([
    ['9', '1', 1],
    ['10', '2', 6],
    ['12', '4', 16],
    ['1', '1', 17],
    ['6', '4', 40],
  ])('month %s week %s → %i', (month, week, expected) => {
    expect(computeRecommendedWeekIndex(month, week)).toBe(expected)
  })

  it('returns null when month or week is missing', () => {
    expect(computeRecommendedWeekIndex('10', null)).toBeNull()
    expect(computeRecommendedWeekIndex('10', undefined)).toBeNull()
    expect(computeRecommendedWeekIndex(null, '2')).toBeNull()
    expect(computeRecommendedWeekIndex(undefined, undefined)).toBeNull()
  })

  it('returns null for values outside the school year', () => {
    expect(computeRecommendedWeekIndex('7', '1')).toBeNull()
    expect(computeRecommendedWeekIndex('9', '5')).toBeNull()
    expect(computeRecommendedWeekIndex(9, 1)).toBeNull()
  })
})

describe('pickRecommendedTiming', () => {
  it('returns month + week only when both are set', () => {
    expect(
      pickRecommendedTiming({ recommendedTiming: { month: '10', week: '2', weekIndex: 6 } }),
    ).toEqual({ month: '10', week: '2' })
    expect(
      pickRecommendedTiming({ recommendedTiming: { month: '10', week: null } }),
    ).toBeUndefined()
    expect(pickRecommendedTiming({ recommendedTiming: null })).toBeUndefined()
    expect(pickRecommendedTiming({})).toBeUndefined()
  })
})

describe('recommendedTiming validation (both or neither)', () => {
  it('accepts both set', () => {
    const sibling = { month: '10', week: '2' }
    expect(validateRecommendedMonth('10', validateArgs('month', sibling))).toBe(true)
    expect(validateRecommendedWeek('2', validateArgs('week', sibling))).toBe(true)
  })

  it('accepts both empty', () => {
    const sibling = { month: null, week: null }
    expect(validateRecommendedMonth(null, validateArgs('month', sibling))).toBe(true)
    expect(validateRecommendedWeek(undefined, validateArgs('week', sibling))).toBe(true)
  })

  it('flags the missing week when only the month is set', () => {
    const sibling = { month: '10', week: null }
    expect(validateRecommendedMonth('10', validateArgs('month', sibling))).toBe(true)
    expect(validateRecommendedWeek(null, validateArgs('week', sibling))).toBe(
      RECOMMENDED_TIMING_WEEK_MISSING,
    )
  })

  it('flags the missing month when only the week is set', () => {
    const sibling = { month: '', week: '3' }
    expect(validateRecommendedMonth('', validateArgs('month', sibling))).toBe(
      RECOMMENDED_TIMING_MONTH_MISSING,
    )
    expect(validateRecommendedWeek('3', validateArgs('week', sibling))).toBe(true)
  })

  it('still rejects values that are not one of the options', () => {
    const sibling = { month: '7', week: '1' }
    expect(validateRecommendedMonth('7', validateArgs('month', sibling))).toBe(
      'validation:invalidSelection',
    )
  })
})

describe('recommendedTimingField config', () => {
  it('is an optional group with no defaults', () => {
    expect(recommendedTimingField).toMatchObject({ name: 'recommendedTiming', type: 'group' })
    for (const name of ['month', 'week', 'weekIndex']) {
      expect(subField(name).required).toBeFalsy()
      expect(subField(name).defaultValue).toBeUndefined()
    }
  })

  it('lists months in school-year order with Hebrew labels', () => {
    expect(subField('month').options?.map((o) => o.value)).toEqual([
      '9',
      '10',
      '11',
      '12',
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
    ])
    expect(subField('month').options?.[0].label).toBe('ספטמבר')
    expect(subField('month').options?.[9].label).toBe('יוני')
    expect(subField('week').options?.map((o) => o.value)).toEqual(['1', '2', '3', '4'])
    expect(subField('week').options?.[3].label).toBe('שבוע 4 (22–סוף החודש)')
  })

  it('keeps weekIndex read-only, indexed, and computed from its siblings', async () => {
    const weekIndex = subField('weekIndex')
    expect(weekIndex).toMatchObject({ type: 'number', index: true, admin: { readOnly: true } })

    const [hook] = weekIndex.hooks?.beforeChange ?? []
    const run = (siblingData: Record<string, unknown>) =>
      hook({ siblingData, value: 99 } as unknown as Parameters<FieldHook>[0])

    expect(await run({ month: '10', week: '2' })).toBe(6)
    expect(await run({ month: '10', week: null })).toBeNull()
  })
})
