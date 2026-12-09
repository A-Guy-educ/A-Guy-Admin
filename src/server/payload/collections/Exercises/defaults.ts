/**
 * Shared Exercise Content Defaults
 *
 * Factory functions for creating default block structures.
 * Used by both server (validation) and client (admin UI).
 */

import type {
  ContentBlock,
  HtmlBlock,
  InlineRichText,
  LatexBlock,
  MediaBlock,
  QuestionAxisBlock,
  QuestionEquationBlock,
  QuestionAlgebraBlock,
  QuestionMultiAxisBlock,
  QuestionFreeResponseBlock,
  QuestionGeometryBlock,
  QuestionMatchingBlock,
  QuestionProofBlock,
  QuestionSelectMcqBlock,
  QuestionSelectTrueFalseBlock,
  QuestionTableBlock,
  RichTextBlock,
  SvgBlock,
  TrueFalseAnswer,
} from './types'
import type { AxisSpecV1 } from '@/infra/contracts/graphics/axis.v1'
import type { NumberLineSpecV1 } from '@/infra/contracts/graphics/numberLine.v1'
import { generateId } from './types'

export { generateId }

// ---------------------------------
// Default Content Container
// ---------------------------------
/** A coordinate plane from -10 to 10, drawn as a static picture. */
export const DEFAULT_PLANE = (): AxisSpecV1 => ({
  kind: 'cartesian',
  units: 1,
  grid: { enabled: true, color: '#e0e0e0' },
  axes: {
    showNumbers: true,
    showLabels: true,
    ticks: 1,
    labels: { x: 'x', y: 'y' },
    origin: { x: 0, y: 0 },
  },
  viewport: { xMin: -10, xMax: 10, yMin: -10, yMax: 10 },
  elements: { points: [], graphs: [] },
  interactive: false,
})

/** A number line from 0 to 1 in quarters. */
export const DEFAULT_NUMBER_LINE = (): NumberLineSpecV1 => ({
  kind: 'numberLine',
  min: '0',
  max: '1',
  step: '1/4',
})

export const DEFAULT_CONTENT: () => { blocks: RichTextBlock[] } = () => ({
  blocks: [
    {
      id: generateId(),
      type: 'rich_text',
      format: 'md-math-v1',
      value: '',
      mediaIds: [],
    },
  ],
})

// ---------------------------------
// Helper for hint/solution blocks
// ---------------------------------
const DEFAULT_HINT_SOLUTION = (): InlineRichText => ({
  type: 'rich_text',
  format: 'md-math-v1',
  value: '',
  mediaIds: [],
})

// ---------------------------------
// True/False Answer
// ---------------------------------
const DEFAULT_TF_ANSWER: TrueFalseAnswer = {
  correctOptionId: 'true',
}

// ---------------------------------
// MCQ Answer
// ---------------------------------
const DEFAULT_MCQ_ANSWER: QuestionSelectMcqBlock['answer'] = {
  multiSelect: false,
  options: [
    {
      id: 'o1',
      content: {
        type: 'rich_text',
        format: 'md-math-v1',
        value: 'Option A',
        mediaIds: [],
      },
    },
    {
      id: 'o2',
      content: {
        type: 'rich_text',
        format: 'md-math-v1',
        value: 'Option B',
        mediaIds: [],
      },
    },
  ],
  correctOptionIds: ['o1'],
}

// ---------------------------------
// Free Response Answer
// ---------------------------------
const DEFAULT_FREE_RESPONSE_ANSWER: QuestionFreeResponseBlock['answer'] = {
  acceptedAnswers: ['4'],
}

// ---------------------------------
// Block Factories (for admin UI Add Block menu)
// ---------------------------------
//
// Type note: written as a literal object followed by `satisfies` (instead of
// the plain `Record<string, () => ContentBlock>` annotation this used to
// carry) so that `keyof typeof ExerciseBlockDefaults` narrows to the actual
// factory keys — not to plain `string`. Callers doing `defaults[key]()` or
// building a menu from `keyof typeof` now get compile-time protection against
// a typo silently returning `undefined`.
export const ExerciseBlockDefaults = {
  rich_text: (): RichTextBlock => ({
    id: generateId(),
    type: 'rich_text',
    format: 'md-math-v1',
    value: '',
    mediaIds: [],
  }),

  question_select: (): QuestionSelectTrueFalseBlock => ({
    id: generateId(),
    type: 'question_select',
    variant: 'true_false',
    selectionMode: 'single',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: '',
      mediaIds: [],
    },
    options: [
      {
        id: 'true',
        value: true,
        label: {
          type: 'rich_text',
          format: 'md-math-v1',
          value: 'True',
          mediaIds: [],
        },
      },
      {
        id: 'false',
        value: false,
        label: {
          type: 'rich_text',
          format: 'md-math-v1',
          value: 'False',
          mediaIds: [],
        },
      },
    ],
    answer: { ...DEFAULT_TF_ANSWER },
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_mcq: (): QuestionSelectMcqBlock => ({
    id: generateId(),
    type: 'question_select',
    variant: 'mcq',
    selectionMode: 'multiple',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: '',
      mediaIds: [],
    },
    answer: {
      multiSelect: true,
      options: DEFAULT_MCQ_ANSWER.options.map((o) => ({
        id: o.id,
        content: { ...o.content },
      })),
      correctOptionIds: [...DEFAULT_MCQ_ANSWER.correctOptionIds],
    },
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_free_response: (): QuestionFreeResponseBlock => ({
    id: generateId(),
    type: 'question_free_response',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: '',
      mediaIds: [],
    },
    answer: { ...DEFAULT_FREE_RESPONSE_ANSWER },
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  // A free-response question in fill-in mode, with a sample blank to show the ___ syntax.
  question_fill_blanks: (): QuestionFreeResponseBlock => ({
    id: generateId(),
    type: 'question_free_response',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: '$5 + ___ = 12$',
      mediaIds: [],
    },
    answer: { acceptedAnswers: ['7'], blanks: [{ acceptedAnswers: ['7'] }] },
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_table: (): QuestionTableBlock => ({
    id: generateId(),
    type: 'question_table',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: 'Complete the table:',
      mediaIds: [],
    },
    table: {
      solutionFill: false,
      headers: ['Column 1', 'Column 2', 'Column 3'],
      rowsData: [
        ['', '', ''],
        ['', '', ''],
      ],
      answers: {},
      showBorders: true,
      showHeader: true,
      columnAlignment: ['left', 'center', 'right'],
    },
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  latex: (): LatexBlock => ({
    id: generateId(),
    type: 'latex',
    latex: '',
    renderMode: 'block',
  }),

  html: (): HtmlBlock => ({
    id: generateId(),
    type: 'html',
    html: '',
  }),

  media: (): MediaBlock => ({
    id: generateId(),
    type: 'media',
    mediaId: '',
  }),

  question_matching: (): QuestionMatchingBlock => ({
    id: generateId(),
    type: 'question_matching',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: '',
      mediaIds: [],
    },
    leftColumn: [
      {
        id: 'l1',
        content: {
          type: 'rich_text',
          format: 'md-math-v1',
          value: 'Item 1',
          mediaIds: [],
        },
      },
      {
        id: 'l2',
        content: {
          type: 'rich_text',
          format: 'md-math-v1',
          value: 'Item 2',
          mediaIds: [],
        },
      },
    ],
    rightColumn: [
      {
        id: 'r1',
        content: {
          type: 'rich_text',
          format: 'md-math-v1',
          value: 'Match A',
          mediaIds: [],
        },
      },
      {
        id: 'r2',
        content: {
          type: 'rich_text',
          format: 'md-math-v1',
          value: 'Match B',
          mediaIds: [],
        },
      },
    ],
    correctPairs: [
      { optionId: 'l1', matchId: 'r1' },
      { optionId: 'l2', matchId: 'r2' },
    ],
    shuffleRightColumn: true,
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_equation: (): QuestionEquationBlock => ({
    id: generateId(),
    type: 'question_equation',
    prompt: DEFAULT_HINT_SOLUTION(),
    equation: { left: '2x + 3', right: 'x + 8' },
    steps: [
      {
        id: generateId(),
        options: [
          { id: 'o1', label: '-3' },
          { id: 'o2', label: '+4' },
          { id: 'o3', label: '-x' },
        ],
        correctOptionId: 'o3',
        result: { left: 'x + 3', right: '8' },
      },
      {
        id: generateId(),
        options: [
          { id: 'o1', label: '+3' },
          { id: 'o2', label: '-3' },
          { id: 'o3', label: '-8' },
        ],
        correctOptionId: 'o2',
        result: { left: 'x', right: '5' },
      },
    ],
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  // An equation block in system mode: two equations in x and y, method left to the student.
  question_equation_system: (): QuestionEquationBlock => ({
    id: generateId(),
    type: 'question_equation',
    prompt: DEFAULT_HINT_SOLUTION(),
    mode: 'system',
    equation: { left: '2x + y', right: '7' },
    steps: [],
    source: '2x + y = 7',
    secondSource: 'x - y = 2',
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_algebra: (): QuestionAlgebraBlock => ({
    id: generateId(),
    type: 'question_algebra',
    prompt: DEFAULT_HINT_SOLUTION(),
    technique: 'expand',
    source: '3(x - 2) + 2(x + 1)',
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_proof: (): QuestionProofBlock => ({
    id: generateId(),
    type: 'question_proof',
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: 'הוכיחו כי $\\triangle KLM \\cong \\triangle XYZ$',
      mediaIds: [],
    },
    given: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: '$KL = XY$, $LM = YZ$, $\\angle KLM = \\angle XYZ$',
      mediaIds: [],
    },
    table: {
      headers: ['טענה', 'נימוק'],
      rowsData: [
        ['$KL = XY$', 'נתון'],
        ['$LM = YZ$', 'נתון'],
        ['$\\angle KLM = \\angle XYZ$', 'נתון'],
        ['$\\triangle KLM \\cong \\triangle XYZ$', ''],
      ],
      answers: { '3-1': 'לפי צ–ז–צ' },
      options: { '3-1': ['לפי צ–ז–צ', 'לפי ז–צ–ז', 'נתון'] },
    },
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  svg: (): SvgBlock => ({
    id: generateId(),
    type: 'svg',
    value:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">\n  <circle cx="100" cy="100" r="50" fill="none" stroke="black" />\n</svg>',
    altText: '',
    displaySize: 'full',
  }),

  question_geometry: (): QuestionGeometryBlock => ({
    id: generateId(),
    type: 'question_geometry',
    prompt: DEFAULT_HINT_SOLUTION(),
    layout: 'textRight' as const,
    geometry: {
      // Square 500×500 canvas so 1 unit x is the same visual length as 1 unit
      // y — circles come out circular, right angles look right. Matches the
      // intro geometry default (IntroGeometryField). Authors can widen it in
      // the Canvas panel; the renderer preserves whatever aspect they pick.
      kind: 'euclidean',
      canvas: { width: 500, height: 500, background: '#ffffff', grid: true },
      elements: {
        points: [
          { name: 'A', x: 150, y: 150, position: 'tl', visible: true, color: '#1a1a2e' },
          { name: 'B', x: 350, y: 150, position: 'tr', visible: true, color: '#1a1a2e' },
          { name: 'C', x: 250, y: 350, position: 'b', visible: true, color: '#1a1a2e' },
        ],
        lines: [],
        circles: [],
        angles: [],
      },
      interactionSpec: {
        enabled: false,
        toolsAllowed: [],
        evaluation: { mode: 'none' },
      },
      interactive: false,
    },
    displaySize: 'full',
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  question_axis: (): QuestionAxisBlock => ({
    id: generateId(),
    type: 'question_axis',
    prompt: DEFAULT_HINT_SOLUTION(),
    layout: 'textRight' as const,
    axis: DEFAULT_PLANE(),
    displaySize: 'full',
    hint: DEFAULT_HINT_SOLUTION(),
    solution: DEFAULT_HINT_SOLUTION(),
    fullSolution: DEFAULT_HINT_SOLUTION(),
  }),

  // An axis question the student answers by marking two named points.
  question_axis_points: (): QuestionAxisBlock => ({
    ...ExerciseBlockDefaults.question_axis(),
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: 'Mark the points $A(2, 3)$ and $B(-4, 1)$.',
      mediaIds: [],
    },
    axis: {
      ...DEFAULT_PLANE(),
      viewportMode: 'manual',
      viewport: { xMin: -6, xMax: 6, yMin: -6, yMax: 6 },
    },
    answer: {
      kind: 'points',
      points: [
        { label: 'A', x: 2, y: 3 },
        { label: 'B', x: -4, y: 1 },
      ],
      snap: 1,
    },
  }),

  // A number line with two boxes to fill in and a number to place between ticks.
  question_number_line: (): QuestionAxisBlock => ({
    ...ExerciseBlockDefaults.question_axis(),
    prompt: {
      type: 'rich_text',
      format: 'md-math-v1',
      value: String.raw`Fill in the missing numbers and place $\frac{1}{3}$ on the line.`,
      mediaIds: [],
    },
    layout: 'textAbove',
    axis: DEFAULT_NUMBER_LINE(),
    answer: { kind: 'numberLine', blanks: ['1/4', '3/4'], marks: ['1/3'] },
  }),

  question_multi_axis: (): QuestionMultiAxisBlock => ({
    id: generateId(),
    type: 'question_multi_axis',
    prompt: DEFAULT_HINT_SOLUTION(),
    textPosition: 'above',
    graphs: [
      {
        id: generateId(),
        label: 'Graph 1',
        axis: {
          kind: 'cartesian',
          units: 1,
          grid: { enabled: true, color: '#e0e0e0' },
          axes: {
            showNumbers: true,
            showLabels: true,
            ticks: 1,
            labels: { x: 'x', y: 'y' },
            origin: { x: 0, y: 0 },
          },
          viewport: { xMin: -10, xMax: 10, yMin: -10, yMax: 10 },
          elements: { points: [], graphs: [] },
        },
        order: 0,
      },
    ],
  }),
} satisfies Record<string, () => ContentBlock>
