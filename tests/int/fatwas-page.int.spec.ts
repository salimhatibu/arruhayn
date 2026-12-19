// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import FatwasPage from '@/app/(frontend)/[locale]/fatwas/page'

const mocks = vi.hoisted(() => ({
  find: vi.fn(),
  getTopicTree: vi.fn(),
  fatwaPageInTopic: vi.fn(),
  search: vi.fn(),
}))

vi.mock('@/lib/payload', () => ({ getPayloadClient: async () => ({ find: mocks.find }) }))
vi.mock('@/lib/search-index', () => ({ search: mocks.search }))
vi.mock('@/lib/topics', () => ({
  getTopicTree: mocks.getTopicTree,
  fatwaPageInTopic: mocks.fatwaPageInTopic,
  trail: (node: { id: number }) => [node],
}))

const fatwas = Array.from({ length: 103 }, (_, i) => ({
  id: i + 1, number: i + 1, title: `Fatwa ${i + 1}`, question: 'Question', status: 'published',
}))
const topic: { id: number; slug: string; name: string; count: number; children: [] } =
  { id: 5, slug: 'topic', name: 'Topic', count: 103, children: [] }

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getTopicTree.mockResolvedValue({ bySlug: new Map([['topic', topic]]), roots: [], total: 103 })
  mocks.search.mockResolvedValue([])
  mocks.find.mockImplementation(({ collection, limit, page, where }: {
    collection: string; limit: number; page?: number; where?: { id?: { in: number[] }; and?: ({ number?: { equals: number }; id?: { in: number[] } })[] }
  }) => {
    if (collection === 'scholars') return { docs: [{ id: 7, name: 'Scholar' }] }
    const number = where?.and?.find((clause) => clause.number)?.number?.equals
    if (number !== undefined) return { docs: fatwas.filter((fatwa) => fatwa.number === number && fatwa.status === 'published') }
    const ids = where?.id?.in ?? where?.and?.find((clause) => clause.id)?.id?.in
    if (ids) {
      return { docs: fatwas.filter((fatwa) => ids.includes(fatwa.id)) }
    }
    const currentPage = page ?? 1
    return { docs: fatwas.slice((currentPage - 1) * limit, currentPage * limit), page: currentPage, totalPages: Math.ceil(fatwas.length / limit) }
  })
  mocks.fatwaPageInTopic.mockImplementation((id: number, page: number, limit: number) => ({
    ids: fatwas.slice((page - 1) * limit, page * limit).map((fatwa) => fatwa.id),
    totalPages: Math.ceil(fatwas.length / limit),
  }))
})

async function renderPage(searchParams: { topic?: string; scholar?: string; page?: string; q?: string }) {
  return renderToStaticMarkup(await FatwasPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve(searchParams) }))
}

describe('fatwa archive pagination', () => {
  it('shows 51 fatwas on full pages without repeating entries', async () => {
    const first = await renderPage({})
    const second = await renderPage({ page: '2', scholar: '7' })
    expect(first.match(/class="story" data-reveal/g)).toHaveLength(51)
    expect(second.match(/class="story" data-reveal/g)).toHaveLength(51)
    expect(first).toContain('Fatwa 1</a>')
    expect(first).not.toContain('Fatwa 52</a>')
    expect(second).toContain('Fatwa 52</a>')
    expect(second).not.toContain('Fatwa 51</a>')
    expect(mocks.find).toHaveBeenCalledWith(expect.objectContaining({
      collection: 'fatwas', limit: 51, page: 2, where: { status: { equals: 'published' }, scholar: { equals: 7 } },
    }))
  })

  describe('fatwa number search', () => {
    it.each(['42', '#42', '٤٢', '۴۲'])('finds published fatwa %s and deduplicates text matches', async (q) => {
      mocks.search.mockResolvedValue([{ type: 'fatwa', id: 42, snippet: '' }, { type: 'fatwa', id: 7, snippet: '' }])
      const html = await renderPage({ q })
      expect(html.match(/Fatwa 42<\/a>/g)).toHaveLength(1)
      expect(html.indexOf('Fatwa 42</a>')).toBeLessThan(html.indexOf('Fatwa 7</a>'))
      expect(mocks.find).toHaveBeenCalledWith(expect.objectContaining({
        collection: 'fatwas', where: { and: [{ number: { equals: 42 } }, { status: { equals: 'published' } }] },
      }))
    })

    it('keeps text searches and does not treat invalid or enormous numbers as fatwa numbers', async () => {
      mocks.search.mockResolvedValue([{ type: 'fatwa', id: 7, snippet: '' }])
      expect(await renderPage({ q: 'marriage 42' })).toContain('Fatwa 7</a>')
      await renderPage({ q: '999999999999999999999999' })
      expect(mocks.find.mock.calls.some(([args]) =>
        args.collection === 'fatwas' && args.where?.and?.some((clause: { number?: unknown }) => clause.number),
      )).toBe(false)
    })
  })

  it('uses the same page size for topic and scholar filters', async () => {
    const html = await renderPage({ topic: 'topic', scholar: '7', page: '2' })
    expect(html.match(/class="story" data-reveal/g)).toHaveLength(51)
    expect(html).toContain('Fatwa 52</a>')
    expect(mocks.fatwaPageInTopic).toHaveBeenCalledWith(5, 2, 51, 7)
  })
})
