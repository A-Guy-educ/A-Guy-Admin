// @vitest-environment jsdom

import '@testing-library/jest-dom'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@payloadcms/ui', () => {
  const setModified = vi.fn()
  return {
    useDocumentInfo: () => ({ id: 'course-1' }),
    useForm: () => ({ setModified }),
    useTranslation: () => ({ i18n: { language: 'en' } }),
  }
})

import { CourseLessonsSorter } from '@/ui/admin/CourseLessonsSorter'

const chapters = [
  { id: 'ch-1', title: 'Fractions', chapterLabel: null, order: 0 },
  { id: 'ch-2', title: 'Old chapter', chapterLabel: null, order: 1 },
]

const lesson = (id: string, chapter: string, order: number, status: string) => ({
  id,
  title: `Lesson ${id}`,
  type: 'learning',
  chapter,
  order,
  status,
})

const mixedLessons = [
  lesson('a', 'ch-1', 0, 'published'),
  lesson('x', 'ch-1', 1, 'archived'),
  lesson('b', 'ch-1', 2, 'draft'),
  lesson('y', 'ch-2', 0, 'archived'),
]

const fetchMock = vi.fn()

function serve(lessons: unknown[]) {
  fetchMock.mockImplementation(async (url: string) => ({
    ok: true,
    json: async () => ({ docs: url.startsWith('/api/chapters') ? chapters : lessons }),
  }))
}

const lessonTitles = () => screen.queryAllByText(/^Lesson [a-z]$/).map((el) => el.textContent)
const toggle = () => screen.findByRole('button', { name: /Show archived/ })

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('CourseLessonsSorter archived toggle', () => {
  it('hides archived lessons and fully archived chapters by default', async () => {
    serve(mixedLessons)
    render(<CourseLessonsSorter />)

    expect(await toggle()).toHaveAttribute('aria-pressed', 'false')
    expect(await toggle()).toHaveTextContent('Show archived (2)')
    expect(lessonTitles()).toEqual(['Lesson a', 'Lesson b'])
    expect(screen.queryByText('Old chapter')).not.toBeInTheDocument()
    // Numbering skips the hidden lesson: a=1, b=2
    expect(screen.getByText('2')).toBeInTheDocument()
    expect(screen.queryByText('3')).not.toBeInTheDocument()
  })

  it('shows them when toggled on and hides them again when toggled off', async () => {
    serve(mixedLessons)
    render(<CourseLessonsSorter />)

    fireEvent.click(await toggle())
    expect(await toggle()).toHaveAttribute('aria-pressed', 'true')
    expect(lessonTitles()).toEqual(['Lesson a', 'Lesson x', 'Lesson b', 'Lesson y'])
    expect(screen.getByText('Old chapter')).toBeInTheDocument()

    fireEvent.click(await toggle())
    expect(lessonTitles()).toEqual(['Lesson a', 'Lesson b'])
  })

  it('moves the lesson that was clicked while an archived one is hidden above it', async () => {
    serve(mixedLessons)
    render(<CourseLessonsSorter />)
    await toggle()

    fireEvent.click(screen.getAllByTitle('Move up')[1])

    await waitFor(() => expect(lessonTitles()).toEqual(['Lesson b', 'Lesson a']))
    const patched = fetchMock.mock.calls
      .filter(([, init]) => init?.method === 'PATCH')
      .map(([url, init]) => [url, JSON.parse(init.body).order])
    expect(patched).toEqual([
      ['/api/lessons/b', 0],
      ['/api/lessons/x', 1],
      ['/api/lessons/a', 2],
    ])
  })

  it('drops the dragged lesson on the right row while an archived one is hidden', async () => {
    serve([...mixedLessons, lesson('c', 'ch-1', 3, 'published')])
    render(<CourseLessonsSorter />)
    await toggle()

    const row = (title: string) => screen.getByText(title).closest('[draggable]')!
    fireEvent.dragStart(row('Lesson c'))
    fireEvent.drop(row('Lesson b'))

    await waitFor(() => expect(lessonTitles()).toEqual(['Lesson a', 'Lesson c', 'Lesson b']))
  })

  it('explains an empty list when every lesson is archived', async () => {
    serve([lesson('y', 'ch-2', 0, 'archived')])
    render(<CourseLessonsSorter />)

    expect(await toggle()).toHaveTextContent('Show archived (1)')
    expect(screen.getByText('All lessons in this course are archived.')).toBeInTheDocument()
  })
})
