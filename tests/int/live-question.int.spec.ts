// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { POST as askLive } from '@/app/svc/live/question/route'
import { GET as listForTeacher, POST as updateForTeacher } from '@/app/svc/staff/classes/[id]/questions/route'

const mocks = vi.hoisted(() => ({
  findByID: vi.fn(),
  find: vi.fn(),
  count: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  staffUser: vi.fn(),
}))
vi.mock('@/lib/payload', () => ({ getPayloadClient: vi.fn(async () => mocks) }))
vi.mock('@/lib/staff', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/staff')>()
  return { ...original, staffUser: mocks.staffUser }
})

const request = (body: object) => new Request('http://localhost/test', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
})
const body = { classId: 7, visitor: 'visitor-123', question: 'A question for the teacher?', name: 'Student', locale: 'ar' }
const params = { params: Promise.resolve({ id: '7' }) }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.findByID.mockResolvedValue({ id: 7, status: 'live', teacher: 4 })
  mocks.count.mockResolvedValue({ totalDocs: 1 })
  mocks.find.mockResolvedValue({ totalDocs: 0, docs: [] })
  mocks.create.mockResolvedValue({ id: 10 })
  mocks.update.mockResolvedValue({})
  mocks.staffUser.mockResolvedValue({ id: 4, roles: ['teacher'] })
})

describe('live class questions', () => {
  it('only accepts questions from joined attendees in a live class', async () => {
    expect((await askLive(request({ ...body, question: 'no' }))).status).toBe(400)
    expect((await askLive(request({ ...body, visitor: '' }))).status).toBe(403)
    mocks.findByID.mockResolvedValueOnce({ id: 7, status: 'ended' })
    expect((await askLive(request(body))).status).toBe(409)
    mocks.count.mockResolvedValueOnce({ totalDocs: 0 })
    expect((await askLive(request(body))).status).toBe(403)
    expect(mocks.create).not.toHaveBeenCalled()
  })

  it('enforces per-class limits and stores an accepted question', async () => {
    mocks.find.mockResolvedValueOnce({ totalDocs: 10, docs: [] })
    expect((await askLive(request(body))).status).toBe(429)
    mocks.find.mockResolvedValueOnce({ totalDocs: 1, docs: [{ createdAt: new Date().toISOString() }] })
    expect((await askLive(request(body))).status).toBe(429)
    expect((await askLive(request(body))).status).toBe(200)
    expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'questions',
      data: expect.objectContaining({ class: 7, question: body.question, language: 'ar', status: 'new' }),
    }))
  })

  it('limits review to the teacher or an admin and rejects questions from another class', async () => {
    mocks.staffUser.mockResolvedValueOnce({ id: 8, roles: ['teacher'] })
    expect((await listForTeacher(new Request('http://localhost/test'), params)).status).toBe(403)
    mocks.findByID.mockResolvedValueOnce({ id: 7, teacher: 4 }).mockResolvedValueOnce({ id: 10, class: 8 })
    expect((await updateForTeacher(request({ id: 10, status: 'answered' }), params)).status).toBe(404)
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('lets the teacher mark their class question answered or new', async () => {
    mocks.findByID.mockResolvedValueOnce({ id: 7, teacher: 4 }).mockResolvedValueOnce({ id: 10, class: 7 })
    expect((await updateForTeacher(request({ id: 10, status: 'answered' }), params)).status).toBe(200)
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'questions', id: 10, data: { status: 'answered' },
    }))
  })
})
