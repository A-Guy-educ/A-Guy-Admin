import { describe, expect, it } from 'vitest'

import {
  isLessonVisible,
  reorderVisibleLessons,
  type LessonVisibility,
} from '@/ui/admin/CourseLessonsSorter/lessonVisibility'

const lesson = (
  id: string,
  status: 'draft' | 'published' | 'archived' = 'published',
  type: 'learning' | 'practice' | 'exam' = 'learning',
) => ({ id, status, type })

const HIDE_ARCHIVED: LessonVisibility = { typeFilter: 'all', showArchived: false }
const SHOW_ALL: LessonVisibility = { typeFilter: 'all', showArchived: true }

const ids = (lessons: { id: string }[] | null) => lessons?.map((l) => l.id)

describe('isLessonVisible', () => {
  it('hides only archived lessons when showArchived is off', () => {
    expect(isLessonVisible(lesson('a', 'archived'), HIDE_ARCHIVED)).toBe(false)
    expect(isLessonVisible(lesson('a', 'draft'), HIDE_ARCHIVED)).toBe(true)
    expect(isLessonVisible(lesson('a', 'published'), HIDE_ARCHIVED)).toBe(true)
  })

  it('combines the type filter with the archived toggle', () => {
    const exams: LessonVisibility = { typeFilter: 'exam', showArchived: true }
    expect(isLessonVisible(lesson('a', 'archived', 'exam'), exams)).toBe(true)
    expect(isLessonVisible(lesson('a', 'published', 'learning'), exams)).toBe(false)
  })
})

describe('reorderVisibleLessons', () => {
  it('moves a lesson past a hidden archived one, which keeps its slot', () => {
    const lessons = [lesson('a'), lesson('x', 'archived'), lesson('b'), lesson('c')]
    expect(ids(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'b', 0))).toEqual(['b', 'x', 'a', 'c'])
    expect(ids(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'a', 2))).toEqual(['b', 'x', 'c', 'a'])
  })

  it('moves the right lesson while a type filter is active', () => {
    const lessons = [lesson('l1'), lesson('e1', 'published', 'exam'), lesson('l2'), lesson('l3')]
    const learning: LessonVisibility = { typeFilter: 'learning', showArchived: true }
    expect(ids(reorderVisibleLessons(lessons, learning, 'l3', 1))).toEqual(['l1', 'e1', 'l3', 'l2'])
  })

  it('is a plain reorder when nothing is hidden, and does not mutate the input', () => {
    const lessons = [lesson('a'), lesson('x', 'archived'), lesson('b')]
    expect(ids(reorderVisibleLessons(lessons, SHOW_ALL, 'b', 0))).toEqual(['b', 'a', 'x'])
    expect(ids(lessons)).toEqual(['a', 'x', 'b'])
  })

  it('returns null when there is nothing to move', () => {
    const lessons = [lesson('a'), lesson('x', 'archived'), lesson('b')]
    expect(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'a', 0)).toBeNull()
    expect(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'a', -1)).toBeNull()
    expect(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'a', 2)).toBeNull()
    expect(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'x', 0)).toBeNull()
    expect(reorderVisibleLessons(lessons, HIDE_ARCHIVED, 'missing', 0)).toBeNull()
  })
})
