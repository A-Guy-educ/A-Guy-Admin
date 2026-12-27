import type { Field, SelectFieldSingleValidation } from 'payload'
import { select } from 'payload/shared'

import {
  SCHOOL_YEAR_MONTHS,
  WEEKS_OF_MONTH,
  computeRecommendedWeekIndex,
  type SchoolYearMonth,
  type WeekOfMonth,
} from '@/server/constants/recommended-timing'

const MONTH_LABELS: Record<SchoolYearMonth, string> = {
  '9': 'ספטמבר',
  '10': 'אוקטובר',
  '11': 'נובמבר',
  '12': 'דצמבר',
  '1': 'ינואר',
  '2': 'פברואר',
  '3': 'מרץ',
  '4': 'אפריל',
  '5': 'מאי',
  '6': 'יוני',
}

const WEEK_LABELS: Record<WeekOfMonth, string> = {
  '1': 'שבוע 1 (1–7)',
  '2': 'שבוע 2 (8–14)',
  '3': 'שבוע 3 (15–21)',
  '4': 'שבוע 4 (22–סוף החודש)',
}

export const RECOMMENDED_TIMING_MONTH_MISSING =
  'Choose a month as well — month and week must be set together (or both left empty).'
export const RECOMMENDED_TIMING_WEEK_MISSING =
  'Choose a week as well — month and week must be set together (or both left empty).'

const isBlank = (value: unknown) => value === null || value === undefined || value === ''

/**
 * Month and week only mean something together. Each select reports when it is
 * the missing half (so the admin error sits on the field to fill in), then
 * falls through to Payload's default option check.
 */
const requirePairedWith =
  (other: 'month' | 'week', message: string): SelectFieldSingleValidation =>
  (value, args) => {
    const siblingData = args.siblingData as Record<string, unknown> | undefined
    if (isBlank(value) && !isBlank(siblingData?.[other])) return message
    return select(value, args)
  }

export const validateRecommendedMonth = requirePairedWith('week', RECOMMENDED_TIMING_MONTH_MISSING)
export const validateRecommendedWeek = requirePairedWith('month', RECOMMENDED_TIMING_WEEK_MISSING)

/**
 * Lessons › recommendedTiming — the boss's yearly plan. Optional and without
 * defaults: lessons stay empty until the plan is imported.
 */
export const recommendedTimingField: Field = {
  name: 'recommendedTiming',
  label: 'Recommended timing',
  type: 'group',
  admin: {
    description:
      'When in the school year this lesson is usually taught. Year-agnostic: month + week of month.',
  },
  fields: [
    {
      type: 'row',
      fields: [
        {
          name: 'month',
          type: 'select',
          options: SCHOOL_YEAR_MONTHS.map((value) => ({ label: MONTH_LABELS[value], value })),
          validate: validateRecommendedMonth,
          admin: { width: '50%' },
        },
        {
          name: 'week',
          type: 'select',
          options: WEEKS_OF_MONTH.map((value) => ({ label: WEEK_LABELS[value], value })),
          validate: validateRecommendedWeek,
          admin: { width: '50%' },
        },
      ],
    },
    {
      name: 'weekIndex',
      type: 'number',
      index: true,
      admin: {
        readOnly: true,
        description:
          'Auto-computed week of the school year: 1 (September, week 1) to 40 (June, week 4). For sorting / filtering.',
      },
      hooks: {
        // siblingData already holds the stored month/week on partial updates
        // (beforeValidate fills untouched fields from the original doc).
        beforeChange: [
          ({ siblingData }) => computeRecommendedWeekIndex(siblingData?.month, siblingData?.week),
        ],
      },
    },
  ],
}
