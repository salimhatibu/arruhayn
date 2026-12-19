// @vitest-environment node
import { sqliteD1Adapter } from '@payloadcms/db-d1-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { buildConfig, getPayload, type CollectionConfig, type Payload } from 'payload'
import { mergeListSearchAndWhere } from 'payload/shared'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy } from 'wrangler'

import TrackQuestion from '@/app/(frontend)/[locale]/ask/track/[id]/page'
import { POST } from '@/app/svc/questions/route'
import { Fatwas } from '@/collections/Fatwas'
import { Questions } from '@/collections/Questions'
import { emailConfigured, sendMail } from '@/lib/email'
import { getPayloadClient } from '@/lib/payload'
import { verifyTurnstile } from '@/lib/turnstile'

vi.mock('@/lib/payload', () => ({ getPayloadClient: vi.fn() }))
vi.mock('@/lib/turnstile', () => ({ verifyTurnstile: vi.fn() }))
vi.mock('@/lib/email', () => ({ emailConfigured: vi.fn(), sendMail: vi.fn() }))

const stub = (slug: string): CollectionConfig => ({ slug, fields: [{ name: 'name', type: 'text' }, { name: 'slug', type: 'text' }] })
let payload: Payload
let dispose: () => Promise<void>

beforeAll(async () => {
  const proxy = await getPlatformProxy<{ D1: D1Database }>({ persist: false, remoteBindings: false })
  dispose = proxy.dispose
  const config = await buildConfig({
    secret: 'question-test-secret',
    admin: { user: 'users' },
    collections: [
      {
        slug: 'users',
        auth: true,
        fields: [
          { name: 'name', type: 'text' },
          { name: 'roles', type: 'select', hasMany: true, options: ['admin', 'reviewer', 'teacher'] },
        ],
      },
      stub('topics'),
      stub('scholars'),
      stub('classes'),
      Questions,
      Fatwas,
    ],
    editor: lexicalEditor(),
    localization: { locales: ['en', 'ar'], defaultLocale: 'en', fallback: true },
    db: sqliteD1Adapter({ binding: proxy.env.D1 }),
  })
  payload = await getPayload({ config })
  await proxy.env.D1.exec('CREATE VIRTUAL TABLE search_index USING fts5(type, ref_id, locale, title, body, keywords)')
  vi.mocked(getPayloadClient).mockResolvedValue(payload)
}, 60_000)

afterAll(async () => {
  await payload?.destroy()
  await dispose?.()
})

beforeEach(() => {
  vi.mocked(verifyTurnstile).mockReset().mockResolvedValue(true)
  vi.mocked(emailConfigured).mockReset().mockReturnValue(false)
  vi.mocked(sendMail).mockReset().mockResolvedValue()
})

const submit = (body: object) =>
  POST(new Request('http://localhost/svc/questions', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))

describe('public questions', () => {
  it('searches fatwa numbers and titles in the admin list, including drafts', async () => {
    const draft = await payload.create({ collection: 'fatwas', data: { number: 98765, title: 'Distinctive admin search title', question: 'A question', status: 'draft' } })
    const collectionConfig = payload.collections.fatwas.config
    for (const term of ['98765', 'Distinctive admin search title']) {
      const where = mergeListSearchAndWhere({ collectionConfig, search: term })
      const found = await payload.find({ collection: 'fatwas', where, depth: 0 })
      expect(found.docs.map((doc) => doc.id)).toContain(draft.id)
    }
  })

  it('updates the current fatwa without versions and preserves its number', async () => {
    const fatwa = await payload.create({ collection: 'fatwas', data: { number: 98766, title: 'Original', question: 'A question', status: 'draft' } })
    const updated = await payload.update({ collection: 'fatwas', id: fatwa.id, data: { title: 'Updated' } })
    expect(updated).toMatchObject({ id: fatwa.id, number: 98766, title: 'Updated' })
    expect(payload.collections.fatwas.config.versions).toBeFalsy()
    await expect(payload.update({ collection: 'fatwas', id: fatwa.id, data: { number: 98767 } })).rejects.toThrow('number cannot be changed')
    expect((await payload.findByID({ collection: 'fatwas', id: fatwa.id })).number).toBe(98766)
  })

  it('creates a private question and returns a tracking link', async () => {
    const res = await submit({ question: 'What is the ruling on this question?', token: 'valid', language: 'ar', locale: 'en' })
    expect(res.status).toBe(201)
    const body = await res.json() as { track: string }
    expect(body.track).toMatch(/^\/en\/ask\/track\/[\w-]{24}$/)
    const found = await payload.find({ collection: 'questions', where: { trackingId: { equals: body.track.split('/').at(-1) } } })
    expect(found.docs[0]).toMatchObject({ question: 'What is the ruling on this question?', language: 'ar', status: 'new' })
  })

  it('rejects invalid questions, email addresses, and failed bot checks', async () => {
    expect((await submit({ question: 'short' })).status).toBe(400)
    const invalidEmail = await submit({ question: 'What is the ruling on this question?', email: 'not-an-email', token: 'valid' })
    expect(invalidEmail.status).toBe(400)
    expect(await invalidEmail.json()).toMatchObject({ code: 'invalidEmail' })
    expect((await submit({ question: 'What is the ruling on this question?', email: 123, token: 'valid' })).status).toBe(400)
    expect((await submit({ question: 'What is the ruling on this question?', email: `${'a'.repeat(250)}@x.co`, token: 'valid' })).status).toBe(400)
    vi.mocked(verifyTurnstile).mockResolvedValue(false)
    expect((await submit({ question: 'What is the ruling on this question?', token: 'invalid' })).status).toBe(403)
  })

  it('stores the supplied email and reports whether the receipt was sent', async () => {
    vi.mocked(emailConfigured).mockReturnValue(true)
    const res = await submit({ question: 'What is the ruling on this question?', email: '  READER@example.com  ', token: 'valid' })
    expect(res.status).toBe(201)
    const body = await res.json() as { track: string; emailed: boolean }
    expect(body.emailed).toBe(true)
    const found = await payload.find({ collection: 'questions', where: { trackingId: { equals: body.track.split('/').at(-1) } } })
    expect(found.docs[0].email).toBe('reader@example.com')
    expect(sendMail).toHaveBeenCalledOnce()
  })

  it('keeps the question and returns its tracking link if receipt delivery fails', async () => {
    vi.mocked(emailConfigured).mockReturnValue(true)
    vi.mocked(sendMail).mockRejectedValue(new Error('mail unavailable'))
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const res = await submit({ question: 'What is the ruling on this question?', email: 'reader@example.com', token: 'valid' })
      expect(res.status).toBe(201)
      const body = await res.json() as { track: string; emailed: boolean }
      expect(body.emailed).toBe(false)
      const found = await payload.find({ collection: 'questions', where: { trackingId: { equals: body.track.split('/').at(-1) } } })
      expect(found.docs).toHaveLength(1)
      expect(log).toHaveBeenCalled()
    } finally {
      log.mockRestore()
    }
  })
})

describe('question review', () => {
  it('keeps the draft-creation control editable in the admin', () => {
    const field = payload.collections.questions.config.fields.find((f) => 'name' in f && f.name === 'createDraft')
    if (!field || field.type !== 'checkbox') throw new Error('Draft checkbox is missing')
    expect(field.admin?.readOnly).toBe(false)
    const review = payload.collections.fatwas.config.fields.find((f) => 'name' in f && f.name === 'markReviewed')
    if (!review || review.type !== 'checkbox') throw new Error('Review checkbox is missing')
    expect(review.admin?.readOnly).toBe(false)
  })

  it('creates one draft and marks the question answered when the fatwa is published', async () => {
    const question = await payload.create({ collection: 'questions', data: { question: 'What is the ruling on this matter?', language: 'en', status: 'new' } })
    const reviewer = await payload.create({
      collection: 'users',
      data: { name: 'Reviewer', email: 'reviewer@example.com', password: 'a-test-password', roles: ['reviewer'] },
    })
    const drafted = await payload.update({ collection: 'questions', id: question.id, data: { createDraft: true }, depth: 0, overrideAccess: false, user: reviewer })
    expect(drafted.status).toBe('drafting')
    expect(drafted.linkedFatwa).toBeTruthy()
    const fatwaId = typeof drafted.linkedFatwa === 'object' ? drafted.linkedFatwa.id : drafted.linkedFatwa!
    const draft = await payload.findByID({ collection: 'fatwas', id: fatwaId, depth: 0 })
    expect(draft).toMatchObject({ status: 'draft', question: question.question, fromQuestion: question.id })
    await payload.update({ collection: 'questions', id: question.id, data: { createDraft: true } })
    expect((await payload.count({ collection: 'fatwas', where: { fromQuestion: { equals: question.id } } })).totalDocs).toBe(1)
    const topic = await payload.create({ collection: 'topics', data: { name: 'Test topic', slug: 'test-topic' } })
    await payload.update({ collection: 'fatwas', id: fatwaId, data: { status: 'published', topics: [topic.id] } })
    const answered = await payload.findByID({ collection: 'questions', id: question.id, depth: 0 })
    expect(answered).toMatchObject({ status: 'answered', linkedFatwa: fatwaId })
    expect(answered.answeredAt).toBeTruthy()
    const reviewed = await payload.update({
      collection: 'fatwas', id: fatwaId, data: { markReviewed: true }, depth: 0, overrideAccess: false, user: reviewer,
    })
    expect(reviewed.reviewedBy).toBe(reviewer.id)
    expect(reviewed.lastReviewedAt).toBeTruthy()
  })

  it('notifies the asker once after an answer is published', async () => {
    vi.mocked(emailConfigured).mockReturnValue(true)
    const question = await payload.create({
      collection: 'questions',
      data: { question: 'What is the answer to this question?', email: 'reader@example.com', trackingId: 'abcdefghijklmnopqrstuvwx', language: 'en', status: 'new' },
    })
    const page = async () => renderToStaticMarkup(await TrackQuestion({ params: Promise.resolve({ locale: 'en', id: 'abcdefghijklmnopqrstuvwx' }) }))
    expect(await page()).toContain('Received, and waiting for a scholar')
    const drafted = await payload.update({ collection: 'questions', id: question.id, data: { createDraft: true }, depth: 0 })
    expect(await page()).toContain('A scholar is writing the answer')
    const fatwaId = typeof drafted.linkedFatwa === 'object' ? drafted.linkedFatwa.id : drafted.linkedFatwa!
    const topic = await payload.create({ collection: 'topics', data: { name: 'Another topic', slug: 'another-topic' } })
    await payload.update({ collection: 'fatwas', id: fatwaId, data: { status: 'published', topics: [topic.id] } })
    expect(sendMail).toHaveBeenCalledOnce()
    const answered = await payload.findByID({ collection: 'questions', id: question.id, depth: 0 })
    expect(answered.answerEmailedAt).toBeTruthy()
    expect(await page()).toContain(`/en/fatwas/${(await payload.findByID({ collection: 'fatwas', id: fatwaId })).number}`)
    await payload.update({ collection: 'questions', id: question.id, data: { status: 'answered' } })
    expect(sendMail).toHaveBeenCalledOnce()
  })

  it('preserves the language when starting an Arabic draft', async () => {
    const question = await payload.create({ collection: 'questions', data: { question: 'ما حكم هذا الأمر في الشريعة الإسلامية؟', language: 'ar', status: 'new' } })
    const drafted = await payload.update({ collection: 'questions', id: question.id, data: { createDraft: true }, depth: 0 })
    const fatwaId = typeof drafted.linkedFatwa === 'object' ? drafted.linkedFatwa.id : drafted.linkedFatwa!
    const draft = await payload.findByID({ collection: 'fatwas', id: fatwaId, locale: 'ar', depth: 0 })
    expect(draft).toMatchObject({ language: 'ar', question: question.question })
  })

  it('does not send an answered notification when a draft is started in the same save', async () => {
    vi.mocked(emailConfigured).mockReturnValue(true)
    const question = await payload.create({
      collection: 'questions',
      data: { question: 'What is the answer to this other question?', email: 'reader@example.com', trackingId: 'zyxwvutsrqponmlkjihgfedc', language: 'en', status: 'new' },
    })
    const result = await payload.update({ collection: 'questions', id: question.id, data: { status: 'answered', createDraft: true }, depth: 0 })
    expect(result.status).toBe('drafting')
    expect(sendMail).not.toHaveBeenCalled()
  })
})
