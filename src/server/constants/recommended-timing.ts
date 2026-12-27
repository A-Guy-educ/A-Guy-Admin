/**
 * Recommended time in the school year for a lesson (Lessons › recommendedTiming).
 * Year-agnostic: a month plus a week of that month, reused every school year.
 * Week of month: 1 = days 1–7, 2 = 8–14, 3 = 15–21, 4 = 22–end of month.
 */

/** Calendar month numbers as stored, in school-year order (September → June). */
export const SCHOOL_YEAR_MONTHS = ['9', '10', '11', '12', '1', '2', '3', '4', '5', '6'] as const

export const WEEKS_OF_MONTH = ['1', '2', '3', '4'] as const

export type SchoolYearMonth = (typeof SCHOOL_YEAR_MONTHS)[number]
export type WeekOfMonth = (typeof WEEKS_OF_MONTH)[number]

export interface RecommendedTiming {
  month: SchoolYearMonth
  week: WeekOfMonth
}

const isMonth = (value: unknown): value is SchoolYearMonth =>
  (SCHOOL_YEAR_MONTHS as readonly unknown[]).includes(value)

const isWeek = (value: unknown): value is WeekOfMonth =>
  (WEEKS_OF_MONTH as readonly unknown[]).includes(value)

/**
 * Position of the week in the school year: September week 1 → 1 … June
 * week 4 → 40. Null when month or week is missing (or not a known value).
 */
export function computeRecommendedWeekIndex(month: unknown, week: unknown): number | null {
  if (!isMonth(month) || !isWeek(week)) return null
  return SCHOOL_YEAR_MONTHS.indexOf(month) * WEEKS_OF_MONTH.length + Number(week)
}

/** The stored month + week of a lesson doc, or undefined when not (fully) set. */
export function pickRecommendedTiming(
  lesson: Record<string, unknown>,
): RecommendedTiming | undefined {
  const timing = lesson.recommendedTiming as { month?: unknown; week?: unknown } | null | undefined
  if (!isMonth(timing?.month) || !isWeek(timing?.week)) return undefined
  return { month: timing.month, week: timing.week }
}
