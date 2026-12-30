/**
 * @fileType unit-test
 * @domain fields
 * @pattern math-topic-taxonomy
 * @ai-summary Tests the lesson/course math topic fields A-Guy-Web reads raw from Mongo
 */
import type { Field } from 'payload'
import { describe, expect, it } from 'vitest'

import { Courses } from '@/server/payload/collections/Courses'
import { Lessons } from '@/server/payload/collections/Lessons'
import { MATH_TOPICS } from '@/server/payload/fields/mathTopics'

type InspectableField = {
  name?: string
  type?: string
  hasMany?: boolean
  required?: boolean
  defaultValue?: unknown
  options?: Array<{ label: unknown; value: string }>
  fields?: Field[]
  tabs?: Array<{ fields: Field[] }>
}

const findField = (fields: Field[], name: string): InspectableField | undefined => {
  for (const field of fields as InspectableField[]) {
    if (field.name === name) return field
    const nested = [field.fields ?? [], ...(field.tabs ?? []).map((tab) => tab.fields)]
    for (const children of nested) {
      const match = findField(children, name)
      if (match) return match
    }
  }
  return undefined
}

const field = (fields: Field[], name: string): InspectableField => {
  const found = findField(fields, name)
  expect(found, name).toBeDefined()
  return found as InspectableField
}

const optionValues = (f: InspectableField) => f.options?.map((o) => o.value)

const TOPIC_VALUES = [
  'algebra',
  'geometry',
  'functions',
  'analytic-geometry',
  'trigonometry',
  'statistics',
  'probability',
  'sequences',
  'calculus',
]

describe('math topic taxonomy', () => {
  it('keeps the option values Web reads', () => {
    expect([...MATH_TOPICS]).toEqual(TOPIC_VALUES)
  })

  describe('Lessons', () => {
    it('declares parentTopic as a single select over the topics', () => {
      const parentTopic = field(Lessons.fields, 'parentTopic')
      expect(parentTopic).toMatchObject({ type: 'select' })
      expect(parentTopic.hasMany).toBeFalsy()
      expect(optionValues(parentTopic)).toEqual(TOPIC_VALUES)
    })

    it('declares subtopic as text and the list fields as hasMany text', () => {
      expect(field(Lessons.fields, 'subtopic')).toMatchObject({ type: 'text' })
      expect(field(Lessons.fields, 'subtopic').hasMany).toBeFalsy()
      for (const name of ['relatedSubtopics', 'searchAliases']) {
        expect(field(Lessons.fields, name), name).toMatchObject({ type: 'text', hasMany: true })
      }
    })

    it('keeps every topic field optional with no default', () => {
      for (const name of ['parentTopic', 'subtopic', 'relatedSubtopics', 'searchAliases']) {
        expect(field(Lessons.fields, name).required, name).toBeFalsy()
        expect(field(Lessons.fields, name).defaultValue, name).toBeUndefined()
      }
    })
  })

  describe('Courses', () => {
    it('declares parallelTopics as an optional hasMany select over the same topics', () => {
      const parallelTopics = field(Courses.fields, 'parallelTopics')
      expect(parallelTopics).toMatchObject({ type: 'select', hasMany: true })
      expect(parallelTopics.required).toBeFalsy()
      expect(parallelTopics.defaultValue).toBeUndefined()
      expect(optionValues(parallelTopics)).toEqual(TOPIC_VALUES)
    })
  })
})
