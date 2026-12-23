// @vitest-environment node
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { describe, expect, it, vi } from 'vitest'

import { FatwaTrust } from '@/components/site/FatwaTrust'
import { calmTitle, repeatsTitle } from '@/lib/format'
import { chooseFront } from '@/lib/front-page'
import { isShared, sharedPage } from '@/lib/shared-pages'

vi.mock('@/lib/payload', () => ({}))
vi.mock('@/lib/topics', () => ({}))

describe('the note under an answer', () => {
  const fatwa = { id: 1, title: 'T', question: 'Q', publishedAt: '2026-12-01T00:00:00Z', sources: [] as never[] }
  const html = (more: object, locale: 'en' | 'ar' = 'en') => renderToStaticMarkup(createElement(FatwaTrust, { fatwa: { ...fatwa, ...more } as never, locale })).replace(/<[^>]*>/g, ' ')
  it('never says an answer was checked unless a person is recorded as checking it', () => {
    for (const reviewedBy of [undefined, null, 5]) expect(html({ reviewedBy })).not.toMatch(/checked|approved/i)
    expect(html({})).toContain('Published here on 1 December 2026.')
    expect(html({}, 'ar')).not.toMatch(/راجع|أُجيزت/)
  })
  it('names the person who checked it', () => {
    expect(html({ reviewedBy: { id: 2, name: 'Reviewer' } })).toContain('Checked and approved by Reviewer')
  })
})

describe('titles', () => {
  it('calms titles typed in capitals and leaves the rest alone', () => {
    expect(calmTitle("THE BOOK OF GOOD MANNERS WAL-ADAB BY SHEIKH AL-EXAMPLE JAMA'AH")).toBe("The Book of Good Manners wal-Adab by Sheikh al-Example Jama'ah")
    for (const title of ['The Book', 'Q&A', 'ZAKAT', 'كتاب الأدب والأخلاق', 'NASA and Hilal']) expect(calmTitle(title)).toBe(title)
  })
  it('knows when a title only repeats the question', () => {
    expect(repeatsTitle('May I pray here…', 'May I pray here, or there?')).toBe(true)
    expect(repeatsTitle('Praying in a park', 'May I pray here?')).toBe(false)
    expect(repeatsTitle('Title', '')).toBe(false)
  })
})

describe('front page choice', () => {
  const c = (id: number, title: string, topic: number | null, question = 'A made-up question?') => ({ id, title, topic, question })
  const section = (topic: number) => topic
  it('takes one from each section before a second from any', () => {
    expect(chooseFront([c(1, 'First title', 1), c(2, 'Second title', 1), c(3, 'Third title', 2), c(4, 'Fourth title', 3)], section, 4)).toEqual([1, 3, 4, 2])
  })
  it('leaves out intimate, distressing and damaged ones, and leads with a headline of its own', () => {
    expect(chooseFront([c(1, 'About menses', 1), c(2, 'Broken |', 2), c(3, 'A made-up question?', 3), c(4, 'A headline', 4), c(5, 'Washing the corpse', 5), c(6, 'Cut short', 6, 'It goes to S= widen')], section, 4)).toEqual([4, 3])
    expect(chooseFront([], section, 4)).toEqual([])
  })
})

describe('shared copies of pages', () => {
  const get = (path: string, headers: Record<string, string> = {}, method = 'GET') => new Request(`https://example.test${path}`, { headers, method })
  it('covers only pages that are the same for everyone', () => {
    for (const path of ['/en', '/ar/fatwas/12', '/en/fatwas?topic=prayer&page=2', '/en/library/3?play=1', '/en/library/series/1']) expect(isShared(get(path)), path).toBe(true)
    for (const path of ['/en/fatwas?q=prayer', '/en/ask', '/en/ask/status/abc', '/en/saved', '/en/live/3', '/en/library', '/en/guides/readiness', '/en/guides/matchmaking', '/en/lists/x', '/svc/live/now', '/admin', '/media/recordings/a.mp3', '/en?token=1'])
      expect(isShared(get(path)), path).toBe(false)
    expect(isShared(get('/en', {}, 'POST'))).toBe(false)
    expect(isShared(get('/en', { 'next-action': 'x' }))).toBe(false)
  })

  function setup() {
    const kept = new Map<string, Response>()
    const waiting: Promise<unknown>[] = []
    const store = { match: async (key: Request): Promise<Response | undefined> => kept.get(key.url)?.clone(), put: async (key: Request, response: Response): Promise<void> => { kept.set(key.url, response) } }
    const visit = (build: () => Promise<Response>, now: number, request = get('/en'), version = 'v1') =>
      sharedPage(request, { build, store, version, now, waitUntil: (p) => waiting.push(p) })
    return { kept, visit, settle: () => Promise.all(waiting) }
  }
  const page = (body: string, init?: ResponseInit) => vi.fn(async () => new Response(body, { headers: { 'cache-control': 'private, no-store' }, ...init }))
  const T = Date.UTC(2026, 0, 1, 12)
  const MIN = 60_000

  it('builds once, then serves the copy, then refreshes it in the background', async () => {
    const { visit, settle } = setup()
    const first = page('one')
    expect(await (await visit(first, T)).text()).toBe('one')
    await settle()
    const second = page('two')
    const hit = await visit(second, T + MIN)
    expect([await hit.text(), hit.headers.get('x-page'), hit.headers.get('cache-control')]).toEqual(['one', 'hit', 'private, no-store'])
    expect(second).not.toHaveBeenCalled()
    expect(await (await visit(second, T + 6 * MIN)).text()).toBe('one')
    await settle()
    expect(await (await visit(page('three'), T + 7 * MIN)).text()).toBe('two')
  })
  it('keeps the last good copy when a refresh fails, but not for ever', async () => {
    const { visit, settle } = setup()
    await visit(page('good'), T)
    await settle()
    const broken = page('bad', { status: 500 })
    expect(await (await visit(broken, T + 6 * MIN)).text()).toBe('good')
    await settle()
    expect(await (await visit(broken, T + 20 * MIN)).text()).toBe('good')
    expect((await visit(broken, T + 31 * MIN)).status).toBe(500)
  })
  it('tries a failed page once more and never keeps a failure', async () => {
    vi.spyOn(console, 'error').mockImplementation((): void => {})
    const { kept, visit, settle } = setup()
    const build = vi.fn().mockResolvedValueOnce(new Response('', { status: 500 })).mockResolvedValueOnce(new Response('ok'))
    expect(await (await visit(build, T)).text()).toBe('ok')
    await settle()
    kept.clear()
    for (const build of [page('', { status: 500 }), page('', { status: 404 }), page('1:E{"digest":"9"}'), page('x', { headers: { 'set-cookie': 'a=1' } })]) await visit(build, T)
    await settle()
    expect(kept.size).toBe(0)
  })
  it('keeps releases, days, languages and page parts apart', async () => {
    const { kept, visit, settle } = setup()
    await visit(page('a'), T)
    await visit(page('b'), T, get('/en'), 'v2')
    await visit(page('c'), T + 24 * 60 * MIN)
    await visit(page('d'), T, get('/ar'))
    await visit(page('e'), T, get('/en', { rsc: '1' }))
    await settle()
    expect(kept.size).toBe(5)
  })
})
