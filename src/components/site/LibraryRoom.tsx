import Link from 'next/link'
import type { Where } from 'payload'

import { t, type Locale } from '@/i18n/dictionary'
import { formatDate, speakerName } from '@/lib/format'
import { getPayloadClient, getTopics } from '@/lib/payload'

import { ListeningRoom, type RoomRecording } from './ListeningRoom'

// The library page, shared by /library and /library/[id] so a link to one recording opens the room
// with that recording chosen.
export async function LibraryRoom({ locale, selectedId, topic: topicSlug }: { locale: Locale; selectedId?: number; topic?: string }) {
  const d = t(locale)
  const L = d.library
  const payload = await getPayloadClient()
  const topics = await getTopics(locale)
  const topic = topics.find((x) => x.slug === topicSlug)
  const where: Where = { status: { equals: 'published' } }
  if (topic) where.topics = { contains: topic.id }
  const [found, all] = await Promise.all([
    payload.find({ collection: 'recordings', locale, where, sort: '-publishedAt', pagination: false, depth: 1 }),
    payload.find({ collection: 'recordings', where: { status: { equals: 'published' } }, pagination: false, depth: 0, select: { topics: true } }),
  ])
  const used = new Set(all.docs.flatMap((r) => (r.topics ?? []).map((tp) => (typeof tp === 'object' ? tp.id : tp))))

  const recordings: RoomRecording[] = found.docs.map((r) => ({
    id: r.id,
    title: r.title,
    teacher: speakerName(r),
    date: formatDate(r.publishedAt, locale),
    duration: r.durationSeconds,
    src: `/media/${r.fileKey.split('/').map(encodeURIComponent).join('/')}`,
    description: r.description,
    topics: (r.topics ?? []).flatMap((tp) => (typeof tp === 'object' ? [{ slug: tp.slug, name: tp.name }] : [])),
  }))
  // A recording opened by link is shown even when the topic filter would hide it.
  if (selectedId && !recordings.some((r) => r.id === selectedId)) {
    const extra = await payload.find({
      collection: 'recordings',
      locale,
      where: { and: [{ id: { equals: selectedId } }, { status: { equals: 'published' } }] },
      limit: 1,
      depth: 1,
    })
    const r = extra.docs[0]
    if (r)
      recordings.unshift({
        id: r.id,
        title: r.title,
        teacher: speakerName(r),
        date: formatDate(r.publishedAt, locale),
        duration: r.durationSeconds,
        src: `/media/${r.fileKey.split('/').map(encodeURIComponent).join('/')}`,
        description: r.description,
        topics: (r.topics ?? []).flatMap((tp) => (typeof tp === 'object' ? [{ slug: tp.slug, name: tp.name }] : [])),
      })
  }

  return (
    <div className="wrap library">
      <header className="library-head">
        <svg className="sparkle head-sparkle" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M10 1v18M1 10h18M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
        </svg>
        <p className="section-kicker">
          {L.kicker} · <span lang={locale === 'ar' ? 'en' : 'ar'}>{locale === 'ar' ? 'Duroos' : 'الدروس'}</span>
        </p>
        <h1>
          {L.headline[0]} <em>{L.headline[1]}</em>
        </h1>
        <p className="section-deck">{L.intro}</p>
        {used.size ? (
          <nav className="library-topics" aria-label={d.topics}>
            <Link className="chip-paper" href={`/${locale}/library`} aria-current={!topic}>
              {L.allTopics}
            </Link>
            {topics
              .filter((tp) => used.has(tp.id))
              .map((tp) => (
                <Link key={tp.id} className="chip-paper" href={`/${locale}/library?topic=${tp.slug}`} aria-current={tp.id === topic?.id}>
                  {tp.name}
                </Link>
              ))}
          </nav>
        ) : null}
      </header>
      <div className="series-link-row">
        <Link className="series-link" href={`/${locale}/library/series`}>
          <span className="series-link-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none">
              <path d="M4.5 5.5c2.8-.9 5.3-.5 7.5 1.2 2.2-1.7 4.7-2.1 7.5-1.2v12c-2.8-.9-5.3-.5-7.5 1.2-2.2-1.7-4.7-2.1-7.5-1.2zM12 6.7v12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="series-link-copy"><span className="series-link-title">{L.series}</span><small>{L.seriesIntro}</small></span>
        </Link>
      </div>
      {recordings.length ? (
        <ListeningRoom recordings={recordings} initialId={selectedId} locale={locale} />
      ) : (
        <p className="empty-state">
          {L.none}
        </p>
      )}
    </div>
  )
}
