/**
 * Integration test: Lessons › recommendedTiming.
 *
 * Saving a lesson persists month + week and the computed weekIndex, partial
 * updates keep them, a half-set timing is rejected, and both duplication
 * engines (single-lesson deep clone, chapter bulk clone) carry the timing over.
 */
import { ObjectId } from 'mongodb'
import { createLocalReq, getPayload, type Payload, type PayloadRequest } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { startMongoContainer, stopMongoContainer } from '@/infra/utils/test/mongodb-container'
import {
  RECOMMENDED_TIMING_MONTH_MISSING,
  RECOMMENDED_TIMING_WEEK_MISSING,
} from '@/server/payload/fields/recommendedTiming'
import { cloneChapterTree } from '@/server/services/duplication/bulk-clone-tree'
import { deepCloneLesson } from '@/server/services/duplication/clone-lesson'

type Timing = { month?: string | null; week?: string | null; weekIndex?: number | null }

let payload: Payload
let req: PayloadRequest
let originalDatabaseUrl: string | undefined
let tenantId: string
let courseId: string
let chapterId: string
let ts: number

async function createLesson(title: string, recommendedTiming?: Timing) {
  return payload.create({
    collection: 'lessons',
    data: {
      title,
      chapter: chapterId,
      order: 0,
      tenant: tenantId,
      locale: 'he',
      ...(recommendedTiming ? { recommendedTiming } : {}),
    } as never,
    overrideAccess: true,
  })
}

async function storedTiming(id: string): Promise<Timing | undefined> {
  const lesson = await payload.findByID({
    collection: 'lessons',
    id,
    depth: 0,
    overrideAccess: true,
  })
  return lesson.recommendedTiming ?? undefined
}

beforeAll(async () => {
  originalDatabaseUrl = process.env.DATABASE_URL
  // @ts-expect-error: TypeScript doesn't allow delete on process.env
  delete process.env.DATABASE_URL
  process.env.DATABASE_URL = await startMongoContainer()

  const config = await import('@payload-config')
  payload = await getPayload({ config: config.default })
  req = await createLocalReq({}, payload)
  ts = Date.now()

  const tenant = await payload.create({
    collection: 'tenants',
    data: { name: `timing-${ts}`, slug: `timing-${ts}` } as never,
    overrideAccess: true,
  })
  tenantId = tenant.id

  const category = await payload.create({
    collection: 'categories',
    data: { title: `Timing Cat ${ts}`, slug: `timing-cat-${ts}`, locale: 'he' } as never,
    overrideAccess: true,
  })

  const course = await payload.create({
    collection: 'courses',
    data: {
      courseLabel: `TM-${ts}`,
      title: `Timing Course ${ts}`,
      categories: [category.id],
      tenant: tenantId,
    } as never,
    overrideAccess: true,
  })
  courseId = course.id

  const chapter = await payload.create({
    collection: 'chapters',
    data: {
      title: `Timing Chapter ${ts}`,
      course: courseId,
      order: 0,
      tenant: tenantId,
      locale: 'he',
    } as never,
    overrideAccess: true,
  })
  chapterId = chapter.id
}, 120_000)

afterAll(async () => {
  if (payload?.db?.destroy) await payload.db.destroy()
  await stopMongoContainer()

  if (originalDatabaseUrl !== undefined) {
    process.env.DATABASE_URL = originalDatabaseUrl
  } else {
    // @ts-expect-error: TypeScript doesn't allow delete on process.env
    delete process.env.DATABASE_URL
  }
})

describe('Lessons recommendedTiming', () => {
  it('persists month + week and computes weekIndex on save', async () => {
    const lesson = await createLesson(`Timed ${ts}`, { month: '10', week: '2' })

    expect(await storedTiming(lesson.id)).toMatchObject({ month: '10', week: '2', weekIndex: 6 })
  })

  it('leaves the timing empty when not provided', async () => {
    const lesson = await createLesson(`Untimed ${ts}`)
    const timing = await storedTiming(lesson.id)

    expect(timing?.month ?? null).toBeNull()
    expect(timing?.week ?? null).toBeNull()
    expect(timing?.weekIndex ?? null).toBeNull()
  })

  it('keeps the timing on an unrelated update and recomputes weekIndex when it changes', async () => {
    const lesson = await createLesson(`Updated ${ts}`, { month: '6', week: '4' })

    await payload.update({
      collection: 'lessons',
      id: lesson.id,
      data: { intro: 'changed' },
      overrideAccess: true,
    })
    expect(await storedTiming(lesson.id)).toMatchObject({ month: '6', week: '4', weekIndex: 40 })

    await payload.update({
      collection: 'lessons',
      id: lesson.id,
      data: { recommendedTiming: { month: '9', week: '1' } },
      overrideAccess: true,
    })
    expect(await storedTiming(lesson.id)).toMatchObject({ month: '9', week: '1', weekIndex: 1 })

    await payload.update({
      collection: 'lessons',
      id: lesson.id,
      data: { recommendedTiming: { month: null, week: null } },
      overrideAccess: true,
    })
    expect((await storedTiming(lesson.id))?.weekIndex ?? null).toBeNull()
  })

  it('rejects a month without a week (and vice versa)', async () => {
    const fieldErrors = (error: unknown) =>
      (error as { data?: { errors?: Array<{ path: string; message: string }> } }).data?.errors

    const monthOnly = await createLesson(`Half month ${ts}`, { month: '10' }).catch((e) => e)
    expect(fieldErrors(monthOnly)).toEqual([
      expect.objectContaining({
        path: 'recommendedTiming.week',
        message: RECOMMENDED_TIMING_WEEK_MISSING,
      }),
    ])

    const weekOnly = await createLesson(`Half week ${ts}`, { week: '3' }).catch((e) => e)
    expect(fieldErrors(weekOnly)).toEqual([
      expect.objectContaining({
        path: 'recommendedTiming.month',
        message: RECOMMENDED_TIMING_MONTH_MISSING,
      }),
    ])
  })

  it('keeps the timing when the lesson is duplicated', async () => {
    const source = await createLesson(`Dup source ${ts}`, { month: '2', week: '3' })

    const copyId = await deepCloneLesson(req, source.id)

    expect(copyId).not.toBe(source.id)
    expect(await storedTiming(copyId)).toMatchObject({ month: '2', week: '3', weekIndex: 23 })
  })

  it('keeps the timing when the chapter is bulk-cloned', async () => {
    const source = await createLesson(`Bulk source ${ts}`, { month: '12', week: '1' })
    const newChapter = await payload.create({
      collection: 'chapters',
      data: {
        title: `Timing Chapter Copy ${ts}`,
        course: courseId,
        order: 1,
        tenant: tenantId,
        locale: 'he',
      } as never,
      overrideAccess: true,
    })

    const counts = await cloneChapterTree(req, {
      sourceChapterId: chapterId,
      newChapterObjectId: new ObjectId(newChapter.id),
      newChapterTitle: newChapter.title,
      courseObjectId: new ObjectId(courseId),
      courseTitle: `Timing Course ${ts}`,
      createdByObjectId: null,
      slugSuffix: `t${ts}`,
    })
    expect(counts.lessonsFailed).toBe(0)

    const clones = await payload.find({
      collection: 'lessons',
      where: { chapter: { equals: newChapter.id }, title: { equals: source.title } },
      depth: 0,
      overrideAccess: true,
    })
    expect(clones.docs).toHaveLength(1)
    expect(clones.docs[0].recommendedTiming).toMatchObject({
      month: '12',
      week: '1',
      weekIndex: 13,
    })
  })
})
