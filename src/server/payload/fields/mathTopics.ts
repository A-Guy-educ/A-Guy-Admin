/**
 * Math topic taxonomy shared by Lessons (parentTopic, subtopic, relatedSubtopics,
 * searchAliases) and Courses (parallelTopics). A-Guy-Web reads these fields raw
 * from Mongo, so field names and option values are a cross-repo contract.
 *
 * @fileType field-config
 * @domain courses
 * @ai-summary Math topic select options and the lesson/course topic taxonomy fields Web reads
 */

import type { Field } from 'payload'

export const MATH_TOPICS = [
  'algebra',
  'geometry',
  'functions',
  'analytic-geometry',
  'trigonometry',
  'statistics',
  'probability',
  'sequences',
  'calculus',
] as const

export type MathTopic = (typeof MATH_TOPICS)[number]

const MATH_TOPIC_LABELS: Record<MathTopic, { en: string; he: string }> = {
  algebra: { en: 'Algebra', he: 'אלגברה' },
  geometry: { en: 'Geometry', he: 'גאומטריה' },
  functions: { en: 'Functions', he: 'פונקציות' },
  'analytic-geometry': { en: 'Analytic geometry', he: 'גאומטריה אנליטית' },
  trigonometry: { en: 'Trigonometry', he: 'טריגונומטריה' },
  statistics: { en: 'Statistics', he: 'סטטיסטיקה' },
  probability: { en: 'Probability', he: 'הסתברות' },
  sequences: { en: 'Sequences', he: 'סדרות' },
  calculus: { en: 'Calculus', he: 'חשבון דיפרנציאלי ואינטגרלי' },
}

const mathTopicOptions = MATH_TOPICS.map((value) => ({ label: MATH_TOPIC_LABELS[value], value }))

/** Lessons › Content tab, right after recommendedTiming. All optional. */
export const lessonTopicFields: Field[] = [
  {
    name: 'parentTopic',
    type: 'select',
    options: mathTopicOptions,
    admin: {
      description: 'Main math topic this lesson belongs to.',
    },
  },
  {
    name: 'subtopic',
    type: 'text',
    admin: {
      description: 'Stable uppercase key, e.g. PARALLELOGRAM. Web matches on it — keep it stable.',
    },
  },
  {
    name: 'relatedSubtopics',
    type: 'text',
    hasMany: true,
    admin: {
      description: 'Subtopic keys of related material (same uppercase format as subtopic).',
    },
  },
  {
    name: 'searchAliases',
    type: 'text',
    hasMany: true,
    admin: {
      description: 'Extra search terms and alternative names students may search for.',
    },
  },
]

/** Courses › parallelTopics. Optional. */
export const parallelTopicsField: Field = {
  name: 'parallelTopics',
  type: 'select',
  hasMany: true,
  options: mathTopicOptions,
  admin: {
    position: 'sidebar',
    description: 'Math topics taught in parallel in this course.',
  },
}
