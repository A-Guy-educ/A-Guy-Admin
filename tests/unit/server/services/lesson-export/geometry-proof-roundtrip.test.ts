import { describe, expect, it } from 'vitest'

import type { GeometryProofV1 } from '@/infra/contracts/graphics/geometry-proof.v1'
import type {
  QuestionGeometryBlock,
  QuestionSelectMcqBlock,
} from '@/server/payload/collections/Exercises/types'
import { buildCanonicalLessonExport } from '@/server/services/lesson-export/to-canonical-format'
import { serializeLessonToText } from '@/server/services/lesson-export/to-text-format'
import { convertTextExerciseV2ToSections } from '@/server/services/text-lesson-import/convert-text-exercise-v2'
import { parseTextLessonV2 } from '@/server/services/text-lesson-import/parse-text-v2'

function inline(value: string) {
  return { type: 'rich_text' as const, format: 'md-math-v1' as const, value, mediaIds: [] }
}

const proof: GeometryProofV1 = {
  givens: [
    { kind: 'parallel', a: ['A', 'B'], b: ['C', 'D'] },
    { kind: 'midpoint', m: 'M', a: 'B', b: 'C' },
  ],
  goals: [
    { kind: 'segment_eq', a: ['A', 'M'], b: ['M', 'D'] },
    { kind: 'angle_measure', angle: ['A', 'M', 'B'], degrees: 40 },
  ],
  mode: 'easy',
}

function proofBlock(withProof: GeometryProofV1 | null = proof): QuestionGeometryBlock {
  return {
    id: 'geo-1',
    type: 'question_geometry',
    prompt: inline(''),
    layout: 'textRight',
    geometry: {
      kind: 'euclidean',
      canvas: { width: 400, height: 300 },
      elements: {
        points: [
          { name: 'A', x: 0, y: 0 },
          { name: 'B', x: 4, y: 0 },
          { name: 'C', x: 4, y: 3 },
          { name: 'D', x: 0, y: 3 },
          { name: 'M', x: 4, y: 1.5 },
        ],
        lines: [
          { from: 'A', to: 'B', style: 'solid' },
          { from: 'C', to: 'D', style: 'solid' },
        ],
        circles: [],
        angles: [],
      },
      ...(withProof ? { proof: withProof } : {}),
    },
    displaySize: 'medium',
  }
}

const mcq: QuestionSelectMcqBlock = {
  id: 'q-mcq',
  type: 'question_select',
  variant: 'mcq',
  selectionMode: 'single',
  prompt: inline('מה אורך AB?'),
  answer: {
    multiSelect: false,
    options: [
      { id: 'o1', content: inline('4') },
      { id: 'o2', content: inline('6') },
    ],
    correctOptionIds: ['o1'],
  },
}

function exportLesson(exerciseBlocks: unknown[], sectionBlocks: unknown[]) {
  return buildCanonicalLessonExport(
    { title: 'Proof', order: 1 },
    [{ id: 'ex-1', content: { blocks: exerciseBlocks } }],
    '',
    new Map([['ex-1', [{ id: 'sec-1', content: { blocks: sectionBlocks } }]]]),
  )
}

function reimportedDrawings(exerciseBlocks: unknown[], sectionBlocks: unknown[]) {
  const text = serializeLessonToText(exportLesson(exerciseBlocks, sectionBlocks))
  const converted = convertTextExerciseV2ToSections(parseTextLessonV2(text).exercises[0])
  const blocks = [...converted.sharedBlocks, ...converted.sections.flatMap((s) => s.blocks)]
  return blocks.filter((b): b is QuestionGeometryBlock => b.type === 'question_geometry')
}

describe('lesson export keeps a geometry proof', () => {
  it('writes the givens, goals and mode into the geometry DSL', () => {
    const canonical = exportLesson([], [proofBlock(), mcq])
    const dsl = canonical.exercises[0].exercise_content.sections[0].section_data.geometryDsl ?? ''
    expect(dsl).toContain('--- הוכחה: נתון ---')
    expect(dsl).toContain('* ישרים מקבילים | AB | CD')
    expect(dsl).toContain('* אמצע קטע | M | BC')
    expect(dsl).toContain('--- הוכחה: צריך להוכיח ---')
    expect(dsl).toContain('* קטעים שווים | AM | MD')
    expect(dsl).toContain('* גודל זווית | AMB | 40°')
    expect(dsl).toContain('* מצב: קל')
    expect(canonical.meta.renderFailures).toEqual([])
  })

  it('gets the same proof back after export and reimport (section drawing)', () => {
    const drawings = reimportedDrawings([], [proofBlock(), mcq])
    expect(drawings).toHaveLength(1)
    expect(drawings[0].geometry.proof).toEqual(proof)
  })

  it('gets the same proof back after export and reimport (exercise drawing)', () => {
    const drawings = reimportedDrawings([proofBlock()], [mcq])
    expect(drawings).toHaveLength(1)
    expect(drawings[0].geometry.proof).toEqual(proof)
  })

  it('adds no proof to a drawing that had none', () => {
    const drawings = reimportedDrawings([proofBlock(null)], [mcq])
    expect(drawings).toHaveLength(1)
    expect(drawings[0].geometry).not.toHaveProperty('proof')
  })
})
