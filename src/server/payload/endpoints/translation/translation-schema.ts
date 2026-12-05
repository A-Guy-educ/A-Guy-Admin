import { z } from 'zod'
import { CONTENT_LOCALES } from '@/server/payload/fields/contentLocale'

export const TRANSLATION_ENGINES = ['ai', 'machine'] as const
export type TranslationEngine = (typeof TRANSLATION_ENGINES)[number]

const engineField = z.enum(TRANSLATION_ENGINES).default('ai')

export const TranslateExerciseSchema = z.object({
  scope: z.literal('exercise'),
  exerciseId: z.string().min(1),
  targetLocale: z.enum(CONTENT_LOCALES),
  targetLessonId: z.string().min(1),
  promptId: z.string().optional(),
  engine: engineField,
})

export const TranslateLessonSchema = z.object({
  scope: z.literal('lesson'),
  lessonId: z.string().min(1),
  targetLocale: z.enum(CONTENT_LOCALES),
  targetChapterId: z.string().min(1),
  includeExercises: z.boolean().default(true),
  promptId: z.string().optional(),
  engine: engineField,
})

export const TranslateChapterSchema = z.object({
  scope: z.literal('chapter'),
  chapterId: z.string().min(1),
  targetLocale: z.enum(CONTENT_LOCALES),
  targetCourseId: z.string().min(1),
  promptId: z.string().optional(),
  engine: engineField,
})

export const TranslateCourseSchema = z.object({
  scope: z.literal('course'),
  courseId: z.string().min(1),
  targetLocale: z.enum(CONTENT_LOCALES),
  promptId: z.string().optional(),
  engine: engineField,
})

export const TranslateRequestSchema = z.discriminatedUnion('scope', [
  TranslateExerciseSchema,
  TranslateLessonSchema,
  TranslateChapterSchema,
  TranslateCourseSchema,
])

export type TranslateRequest = z.infer<typeof TranslateRequestSchema>
