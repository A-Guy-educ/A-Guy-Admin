/**
 * "Full lesson JSON" — a lossless export of a lesson exactly as stored
 * (every exercise, section and content block, with all answers, graphics and
 * display settings). Meant to be edited by an LLM (ChatGPT / Gemini) and
 * imported back. The block shapes are the Exercises `ContentBlockSchema`;
 * this file only defines the wrapper. Zod-only so the import page's client
 * preview can use it too.
 *
 * Version 2 writes blocks in compact form (see compact-blocks.ts: no block ids,
 * rich text as plain strings). Version 1 files (full blocks) still import.
 */
import { z } from 'zod'

import { SCHOOL_YEAR_MONTHS, WEEKS_OF_MONTH } from '@/server/constants/recommended-timing'

export const FULL_LESSON_FORMAT = 'aguy-lesson-full'
export const FULL_LESSON_VERSION = 2

/** Read by the LLM editing the file — keep it short and rule-focused. */
export const FULL_LESSON_INSTRUCTIONS = [
  'Complete A-Guy lesson export. Edit it, then import the whole file back.',
  'Keep "format" and "version" unchanged.',
  '"lesson" holds the lesson-page fields (formulas, commonMistakes, …) and the lesson\'s own "blocks" (same block rules).',
  'Each exercise has "blocks" (shown above its sections) and "sections"; every section needs at least one block.',
  'Keep every block\'s "type" and required fields; do not invent block types or field names. Blocks have no "id".',
  'Text values are plain Markdown strings with LaTeX math ($...$ inline, $$...$$ display); a text-only block is just a string inside "blocks".',
  'Text with attached media stays a {"type":"rich_text",...,"mediaIds":[...]} object — keep that shape.',
  'question_select (mcq): every id in answer.correctOptionIds must match an option id; single-select has exactly one.',
  'media blocks and "mediaIds" point at uploaded files — never invent those ids.',
].join(' ')

const SectionSchema = z.object({
  title: z.string().min(1),
  exerciseType: z.string().optional(),
  mainSkill: z.string().nullable().optional(),
  subSkills: z.array(z.string()).nullable().optional(),
  objective: z.string().nullable().optional(),
  // Block shapes are validated one by one in the importer for precise paths.
  blocks: z.array(z.unknown()).min(1, 'a section needs at least one block'),
})

const ExerciseSchema = z.object({
  title: z.string().min(1),
  subject: z.string().nullable().optional(),
  topic: z.string().nullable().optional(),
  showQuestionNumbering: z.boolean().nullable().optional(),
  blocks: z.array(z.unknown()).default([]),
  sections: z.array(SectionSchema).default([]),
})

const optionalText = z.string().nullable().optional()

const LessonSchema = z.object({
  title: z.string().min(1),
  type: z.enum(['learning', 'practice', 'exam']).optional(),
  topic: optionalText,
  lessonObjective: optionalText,
  intro: optionalText,
  publicExplanation: optionalText,
  estimatedMinutes: z.number().int().positive().nullable().optional(),
  description: optionalText,
  formulas: optionalText,
  examples: optionalText,
  commonMistakes: optionalText,
  additionalNotes: optionalText,
  lessonContextText: optionalText,
  // Yearly-plan slot; weekIndex is recomputed on save so it isn't carried.
  recommendedTiming: z
    .object({ month: z.enum(SCHOOL_YEAR_MONTHS), week: z.enum(WEEKS_OF_MONTH) })
    .nullable()
    .optional(),
  // The lesson's own block stream (Lesson › Blocks tab), validated per block.
  blocks: z.array(z.unknown()).default([]),
})

export const FullLessonFileSchema = z.object({
  format: z.literal(FULL_LESSON_FORMAT),
  version: z.union([z.literal(1), z.literal(FULL_LESSON_VERSION)]),
  instructions: z.string().optional(),
  lesson: LessonSchema,
  exercises: z.array(ExerciseSchema).min(1, 'the file has no exercises'),
})

export type FullLessonFile = z.infer<typeof FullLessonFileSchema>
export type FullLessonExercise = FullLessonFile['exercises'][number]
export type FullLessonSection = FullLessonExercise['sections'][number]

/** Cheap shape sniff used to route a `.json` upload to the full-lesson importer. */
export function isFullLessonJson(json: unknown): boolean {
  return (
    typeof json === 'object' &&
    json !== null &&
    (json as { format?: unknown }).format === FULL_LESSON_FORMAT
  )
}
