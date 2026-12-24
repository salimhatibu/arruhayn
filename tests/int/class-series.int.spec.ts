// @vitest-environment node
import { sqliteD1Adapter, type MigrateUpArgs } from '@payloadcms/db-d1-sqlite'
import { drizzle } from '@payloadcms/db-d1-sqlite/drizzle/d1'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { JSDOM } from 'jsdom'
import { buildConfig, getPayload, type CollectionConfig, type Payload } from 'payload'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { getPlatformProxy } from 'wrangler'

import SeriesPage from '@/app/(frontend)/[locale]/library/series/page'
import SeriesDetailPage from '@/app/(frontend)/[locale]/library/series/[id]/page'
import LibraryPage from '@/app/(frontend)/[locale]/library/page'
import RecordingsPage from '@/app/(frontend)/[locale]/library/recordings/page'
import { Classes } from '@/collections/Classes'
import { ClassSeries } from '@/collections/ClassSeries'
import { Media } from '@/collections/Media'
import { Recordings } from '@/collections/Recordings'
import { LibraryRoom } from '@/components/site/LibraryRoom'
import { getSeriesEpisodes } from '@/lib/class-series'
import { getPayloadClient, getTopics } from '@/lib/payload'
import { down, up } from '@/migrations/20261216_040424_class_series'
import { down as downCovers, up as upCovers } from '@/migrations/20261216_045130_class_covers'

vi.mock('@/lib/payload', () => ({ getPayloadClient: vi.fn(), getTopics: vi.fn() }))

const stub = (slug: string): CollectionConfig => ({ slug, fields: [{ name: 'name', type: 'text' }] })
let payload: Payload
let dispose: () => Promise<void>
let database: D1Database

beforeAll(async () => {
  const proxy = await getPlatformProxy<{ D1: D1Database }>({ persist: false, remoteBindings: false })
  dispose = proxy.dispose
  database = proxy.env.D1
  payload = await getPayload({ config: await buildConfig({
    secret: 'series-test-secret',
    admin: { user: 'users' },
    collections: [
      { slug: 'users', auth: true, fields: [{ name: 'name', type: 'text' }, { name: 'roles', type: 'select', hasMany: true, options: ['admin', 'teacher'] }] },
      stub('topics'), stub('questions'), stub('class-joins'),
      { ...Media, fields: [...Media.fields, { name: '_objectKey', type: 'text' }] },
      ClassSeries, Classes, Recordings,
    ],
    editor: lexicalEditor(),
    localization: { locales: ['en', 'ar'], defaultLocale: 'en', fallback: true },
    db: sqliteD1Adapter({ binding: proxy.env.D1 }),
  }) })
  vi.mocked(getPayloadClient).mockResolvedValue(payload)
  vi.mocked(getTopics).mockResolvedValue([])
}, 60_000)

afterAll(async () => {
  await payload?.destroy()
  await dispose?.()
})

describe('class series', () => {
  it('combines live classes and published recordings while respecting series and visibility', async () => {
    const user = await payload.create({ collection: 'users', data: { email: 'teacher@example.test', password: 'testing1234', name: 'Teacher', roles: ['teacher'] } })
    const a = await payload.create({ collection: 'class-series', data: { title: 'Series A' } })
    const b = await payload.create({ collection: 'class-series', data: { title: 'Series B' } })
    const makeClass = (title: string, series: number, status: 'scheduled' | 'cancelled', episodeNumber?: number) =>
      payload.create({ collection: 'classes', data: { title, teacher: user.id, startsAt: '2026-01-01T10:00:00Z', series, status, episodeNumber } })
    const live = await makeClass('Live lesson', a.id, 'scheduled', 2)
    const classOnly = await makeClass('Upcoming lesson', a.id, 'scheduled', 3)
    const cancelled = await makeClass('Cancelled lesson', a.id, 'cancelled')
    const other = await makeClass('Other series lesson', b.id, 'scheduled')
    const recording = (title: string, data: { series?: number; class?: number; status: 'draft' | 'published'; episodeNumber?: number }) =>
      payload.create({ collection: 'recordings', data: { title, teacher: user.id, fileKey: `${title}.mp3`, ...data } })
    const inherited = await recording('Live audio', { class: live.id, status: 'published' })
    const secondPart = await recording('Live audio part two', { class: live.id, status: 'published' })
    await recording('Draft audio', { series: a.id, status: 'draft' })
    await recording('Cancelled audio', { class: cancelled.id, status: 'published' })
    const first = await recording('Uploaded episode', { series: a.id, status: 'published', episodeNumber: 1 })
    const conflict = await recording('Moved audio', { class: other.id, series: a.id, status: 'published' })
    const standalone = await recording('Standalone audio', { status: 'published' })
    await payload.create({ collection: 'classes', data: { title: 'Future lesson', teacher: user.id, startsAt: '2099-01-01T10:00:00Z', status: 'scheduled' } })
    await payload.create({ collection: 'classes', data: { title: 'Live now lesson', teacher: user.id, startsAt: '2026-01-01T10:00:00Z', status: 'live' } })
    await database.batch([
      database.prepare("INSERT INTO media (id, filename, mime_type) VALUES (9000, 'test-cover.png', 'image/png')"),
      database.prepare("INSERT INTO media_locales (alt, _locale, _parent_id) VALUES ('Cover', 'en', 9000)"),
      database.prepare("UPDATE class_series SET created_at = '2025-01-01T00:00:00.000Z' WHERE id = ?").bind(a.id),
      database.prepare("UPDATE class_series SET created_at = '2026-01-01T00:00:00.000Z' WHERE id = ?").bind(b.id),
    ])
    await payload.update({ collection: 'class-series', id: a.id, data: { cover: 9000 } })
    await payload.update({ collection: 'classes', id: live.id, data: { cover: 9000 } })
    await payload.update({ collection: 'recordings', id: first.id, data: { cover: 9000 } })
    const episodes = await getSeriesEpisodes(payload, 'en', a.id)
    expect(episodes.map((e) => e.number)).toEqual([1, 2, 3, null])
    expect(episodes[0].recordings.map((r) => r.id)).toEqual([first.id])
    expect(episodes[1].class?.id).toBe(live.id)
    expect(episodes[1].recordings.map((r) => r.id)).toEqual([inherited.id, secondPart.id])
    expect(episodes[2].class?.id).toBe(classOnly.id)
    expect(episodes[3].class).toBeUndefined()
    expect(episodes[3].recordings[0].id).toBe(conflict.id)
    expect((await getSeriesEpisodes(payload, 'en', b.id)).flatMap((e) => e.recordings)).toHaveLength(0)

    const html = renderToStaticMarkup(await SeriesDetailPage({ params: Promise.resolve({ locale: 'en', id: String(a.id) }) }))
    const index = renderToStaticMarkup(await SeriesPage({ params: Promise.resolve({ locale: 'en' }) }))
    expect(index).toContain(`/en/library/series/${a.id}`)
    expect(index).not.toContain('/media/test-cover.png')
    expect(index).not.toContain('class-shelf')
    const seriesLinks = [...new JSDOM(index).window.document.querySelectorAll('.series-episodes a')]
    expect(seriesLinks.map((link) => link.getAttribute('href'))).toEqual([`/en/library/series/${b.id}`, `/en/library/series/${a.id}`])
    expect(html).not.toContain('/media/test-cover.png')
    expect(html).not.toContain('class-shelf')
    const document = new JSDOM(html).window.document
    const rows = [...document.querySelectorAll('.series-episodes > li')]
    expect(rows.map((row) => row.querySelector('.series-episode-number')?.textContent)).toEqual(['Episode 1', 'Episode 2', 'Episode 3', 'Episode 4'])
    expect(document.querySelector('.series-speakers')?.textContent).toBe('Teacher')
    expect(rows.every((row) => !row.textContent?.includes('Teacher'))).toBe(true)
    expect(rows.every((row) => row.querySelector('input[type="checkbox"]'))).toBe(true)
    expect(rows[0].textContent).toContain('Uploaded episode')
    expect(rows[0].querySelector('.series-episode-main')?.getAttribute('href')).toBe(`/en/library/${first.id}?play=1`)
    expect(rows[1].querySelector('.series-episode-main')?.getAttribute('href')).toBe(`/en/library/${inherited.id}?play=1`)
    expect(rows[1].querySelector(`a[href="/en/library/${secondPart.id}?play=1"]`)).not.toBeNull()
    expect(rows[1].querySelector(`a[href="/en/live/${live.id}"]`)).not.toBeNull()
    expect(rows[2].querySelector('.series-episode-main')?.getAttribute('href')).toBe(`/en/live/${classOnly.id}`)
    await database.batch([
      database.prepare("INSERT INTO media (id, filename, mime_type, _objectkey) VALUES (9001, 'new cover.png', 'image/png', 'upload-id')"),
      database.prepare("INSERT INTO media_locales (alt, _locale, _parent_id) VALUES ('New cover', 'en', 9001)"),
    ])
    await payload.update({ collection: 'class-series', id: a.id, data: { cover: 9001 } })
    const updatedIndex = renderToStaticMarkup(await SeriesPage({ params: Promise.resolve({ locale: 'en' }) }))
    expect(updatedIndex).not.toContain('/media/upload-id/new%20cover.png')
    const library = renderToStaticMarkup(await LibraryRoom({ locale: 'en', selectedId: inherited.id }))
    expect(library).toContain('room-layout')
    expect(library).toContain('Episode 2')
    expect(library).toContain(`/en/library/series/${a.id}`)
    expect(library).toContain('<audio')
    expect(library).not.toContain('Live audio part two')
    expect(library).not.toContain('class-shelf')
    expect(library).not.toContain('shelf-details')
    expect(html).toContain(`/en/library/${inherited.id}`)
    expect(html).toContain(`/en/live/${live.id}`)
    expect(html).not.toContain('Draft audio')
    expect(html).not.toContain('Cancelled lesson')
    const arabic = renderToStaticMarkup(await SeriesDetailPage({ params: Promise.resolve({ locale: 'ar', id: String(a.id) }) }))
    expect(arabic).toContain('جميع التسجيلات')
    expect(arabic).toContain('dir="ltr" lang="en"')
    expect(arabic).not.toContain('Draft audio')
    const overview = renderToStaticMarkup(await RecordingsPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) }))
    expect(overview).toContain(`/en/library/series/${a.id}`)
    expect(overview).toContain('/media/upload-id/new%20cover.png')
    expect(overview).toContain(`href="/en/library/${standalone.id}?play=1"`)
    expect(overview).not.toContain('Live audio')
    expect(overview).not.toContain('Cancelled audio')
    const landing = renderToStaticMarkup(await LibraryPage({ params: Promise.resolve({ locale: 'en' }), searchParams: Promise.resolve({}) }))
    expect(landing).toContain('/en/library/recordings')
    expect(landing).toContain('Standalone audio')
    expect(landing).toContain('Future lesson')
    expect(landing).toContain('Live now lesson')
    expect(landing).not.toContain('Cancelled lesson')

    await payload.delete({ collection: 'class-series', id: a.id })
    const remainingClass = await payload.findByID({ collection: 'classes', id: live.id })
    const remainingRecording = await payload.findByID({ collection: 'recordings', id: first.id })
    expect(remainingClass.series).toBeNull()
    expect(remainingRecording.series).toBeNull()
  }, 60_000)

  it('returns more than 200 recordings and fetches inherited recordings across class batches', async () => {
    const user = await payload.create({ collection: 'users', data: { email: 'batch@example.test', password: 'testing1234', name: 'Teacher', roles: ['teacher'] } })
    const series = await payload.create({ collection: 'class-series', data: { title: 'Large series' } })
    await database.batch([
      database.prepare(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i < 205)
        INSERT INTO recordings (id, teacher_id, series_id, file_key, status) SELECT 10000+i, ?, ?, 'file', 'published' FROM n`).bind(user.id, series.id),
      database.prepare(`INSERT INTO recordings_locales (title, _locale, _parent_id)
        SELECT 'Uploaded ' || id, 'en', id FROM recordings WHERE id BETWEEN 10001 AND 10205`),
      database.prepare(`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i < 51)
        INSERT INTO classes (id, teacher_id, series_id, starts_at, status) SELECT 20000+i, ?, ?, '2026-01-01T10:00:00Z', 'ended' FROM n`).bind(user.id, series.id),
      database.prepare(`INSERT INTO classes_locales (title, _locale, _parent_id)
        SELECT 'Class ' || id, 'en', id FROM classes WHERE id BETWEEN 20001 AND 20051`),
      database.prepare(`INSERT INTO recordings (id, teacher_id, class_id, file_key, status)
        SELECT id+10000, ?, id, 'file', 'published' FROM classes WHERE id BETWEEN 20001 AND 20051`).bind(user.id),
      database.prepare(`INSERT INTO recordings_locales (title, _locale, _parent_id)
        SELECT 'Linked ' || id, 'en', id FROM recordings WHERE id BETWEEN 30001 AND 30051`),
    ])
    const episodes = await getSeriesEpisodes(payload, 'en', series.id)
    expect(episodes).toHaveLength(256)
    expect(episodes.filter((e) => e.class && e.recordings.length === 1)).toHaveLength(51)
  }, 60_000)

  it('migrates and rolls back without deleting existing classes or recordings', async () => {
    const proxy = await getPlatformProxy<{ D1: D1Database }>({ persist: false, remoteBindings: false })
    try {
      await proxy.env.D1.exec(`CREATE TABLE classes (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE recordings (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE payload_locked_documents_rels (id INTEGER PRIMARY KEY);
INSERT INTO classes VALUES (1, 'class');
INSERT INTO recordings VALUES (1, 'recording');`)
      const args = { db: drizzle(proxy.env.D1) } as MigrateUpArgs
      await up(args)
      await proxy.env.D1.exec(`INSERT INTO class_series(id) VALUES (1);
UPDATE classes SET series_id = 1, episode_number = 1 WHERE id = 1;
UPDATE recordings SET series_id = 1 WHERE id = 1;`)
      await down(args)
      expect((await proxy.env.D1.prepare('SELECT title FROM classes WHERE id = 1').first())?.title).toBe('class')
      expect((await proxy.env.D1.prepare('SELECT title FROM recordings WHERE id = 1').first())?.title).toBe('recording')
    } finally {
      await proxy.dispose()
    }
  }, 60_000)

  it('adds and rolls back image references while preserving existing rows', async () => {
    const proxy = await getPlatformProxy<{ D1: D1Database }>({ persist: false, remoteBindings: false })
    try {
      await proxy.env.D1.exec(`CREATE TABLE media (id INTEGER PRIMARY KEY);
CREATE TABLE classes (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE recordings (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE class_series (id INTEGER PRIMARY KEY, title TEXT);
INSERT INTO media VALUES (1);
INSERT INTO classes VALUES (1, 'class');
INSERT INTO recordings VALUES (1, 'recording');
INSERT INTO class_series VALUES (1, 'series');`)
      const args = { db: drizzle(proxy.env.D1) } as MigrateUpArgs
      await upCovers(args)
      await proxy.env.D1.exec('UPDATE classes SET cover_id=1; UPDATE recordings SET cover_id=1; UPDATE class_series SET cover_id=1; DELETE FROM media WHERE id=1;')
      expect((await proxy.env.D1.prepare('SELECT cover_id FROM classes').first())?.cover_id).toBeNull()
      await downCovers(args)
      expect((await proxy.env.D1.prepare('SELECT title FROM classes').first())?.title).toBe('class')
      expect((await proxy.env.D1.prepare('SELECT title FROM recordings').first())?.title).toBe('recording')
      expect((await proxy.env.D1.prepare('SELECT title FROM class_series').first())?.title).toBe('series')
    } finally {
      await proxy.dispose()
    }
  }, 60_000)
})
