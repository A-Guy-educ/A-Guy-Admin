export type LessonType = 'learning' | 'practice' | 'exam'
export type LessonStatus = 'draft' | 'published' | 'archived'

export interface LessonVisibility {
  typeFilter: 'all' | LessonType
  showArchived: boolean
}

interface FilterableLesson {
  id: string
  type: LessonType
  status: LessonStatus
}

export function isLessonVisible(
  lesson: Pick<FilterableLesson, 'type' | 'status'>,
  { typeFilter, showArchived }: LessonVisibility,
): boolean {
  if (!showArchived && lesson.status === 'archived') return false
  return typeFilter === 'all' || lesson.type === typeFilter
}

/**
 * Moves a lesson to a position among the *visible* rows and returns the full
 * list. Hidden lessons keep their slots, so reordering what is on screen never
 * shuffles what is not. Returns null when there is nothing to move.
 */
export function reorderVisibleLessons<T extends FilterableLesson>(
  lessons: T[],
  visibility: LessonVisibility,
  lessonId: string,
  toVisibleIdx: number,
): T[] | null {
  const visible = lessons.filter((l) => isLessonVisible(l, visibility))
  const moved = visible.find((l) => l.id === lessonId)
  if (!moved || toVisibleIdx < 0 || toVisibleIdx >= visible.length) return null
  if (visible[toVisibleIdx].id === lessonId) return null

  const others = visible.filter((l) => l.id !== lessonId)
  const reordered = [...others.slice(0, toVisibleIdx), moved, ...others.slice(toVisibleIdx)]

  let next = 0
  return lessons.map((l) => (isLessonVisible(l, visibility) ? reordered[next++] : l))
}
