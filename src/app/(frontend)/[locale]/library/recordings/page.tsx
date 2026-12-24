import Link from 'next/link'
import type { Metadata } from 'next'

import { t, type Locale } from '@/i18n/dictionary'
import { PageHead } from '@/components/site/PageHead'
import { coverImage } from '@/lib/cover'
import { calmTitle, speakerName, textDir } from '@/lib/format'
import { getPayloadClient, getTopics } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<{ topic?: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return { title: t(locale).library.collection }
}

export default async function RecordingsPage({ params, searchParams }: Props) {
  const { locale } = await params
  const { topic: topicSlug } = await searchParams
  const d = t(locale)
  const payload = await getPayloadClient()
  const topics = await getTopics(locale)
  const topic = topics.find((item) => item.slug === topicSlug)
  const [recordings, series] = await Promise.all([
    payload.find({ collection: 'recordings', locale, where: { status: { equals: 'published' } }, sort: '-publishedAt', pagination: false, depth: 2 }),
    payload.find({ collection: 'class-series', locale, sort: ['-createdAt', '-id'], pagination: false, depth: 1 }),
  ])
  const eligible = recordings.docs.filter((r) => r.series != null || !(typeof r.class === 'object' && r.class?.status === 'cancelled'))
  const visible = topic ? eligible.filter((r) => r.topics?.some((t) => (typeof t === 'object' ? t.id : t) === topic.id)) : eligible
  const seriesId = (r: (typeof visible)[number]) => {
    const own = typeof r.series === 'object' ? r.series?.id : r.series
    const cls = typeof r.class === 'object' ? r.class : null
    const inherited = typeof cls?.series === 'object' ? cls.series?.id : cls?.series
    return own ?? inherited
  }
  const grouped = new Set(visible.map(seriesId).filter((id): id is number => id != null))
  const standalone = visible.filter((r) => seriesId(r) == null)
  const used = new Set(eligible.flatMap((r) => (r.topics ?? []).map((tp) => typeof tp === 'object' ? tp.id : tp)))
  return (
    <div className="wrap duroos">
      <p><Link className="read-link" href={`/${locale}/library`}>{locale === 'ar' ? '→' : '←'} {d.nav.library}</Link></p>
      <PageHead locale={locale} kicker={d.library.kicker} title={d.library.collection} deck={d.library.resumeNotice} />
      {used.size ? <nav className="library-topics" aria-label={d.topics}>
        <Link className="chip-paper" href={`/${locale}/library/recordings`} aria-current={!topic}>{d.library.allTopics}</Link>
        {topics.filter((tp) => used.has(tp.id)).map((tp) => <Link key={tp.id} className="chip-paper" href={`/${locale}/library/recordings?topic=${encodeURIComponent(tp.slug)}`} aria-current={tp.id === topic?.id}>{tp.name}</Link>)}
      </nav> : null}
      {series.docs.some((s) => grouped.has(s.id)) ? <section className="duroos-section">
        <h2>{d.library.series}</h2>
        <div className="duroos-series-grid">
          {series.docs.filter((s) => grouped.has(s.id)).map((s) => {
            const cover = coverImage(s.cover)
            return <Link key={s.id} className="duroos-series-card" data-story href={`/${locale}/library/series/${s.id}`}>
              <span className="duroos-cover" data-carry={`/library/series/${s.id}`}>{cover ? <img src={cover} alt="" loading="lazy" decoding="async" /> : <span aria-hidden="true">✦</span>}</span>
              <span className="duroos-series-title" {...textDir(s.title, locale)}>{calmTitle(s.title)}</span><span className="duroos-row-action">{d.library.open} →</span>
            </Link>
          })}
        </div>
      </section> : null}
      {standalone.length ? <section className="duroos-section"><h2>{d.library.standalone}</h2><ul className="duroos-list">
        {standalone.map((r) => <li key={r.id}><Link className="duroos-row" data-story href={`/${locale}/library/${r.id}?play=1`}>
          <span><strong {...textDir(r.title, locale)}>{calmTitle(r.title)}</strong><small>{[r.episodeNumber != null ? d.library.episode(r.episodeNumber) : null, r.durationSeconds ? d.library.length(Math.round(r.durationSeconds / 60)) : null, speakerName(r)].filter(Boolean).join(' · ')}</small></span><span className="duroos-play" role="img" aria-label={d.library.play} data-carry={`/library/${r.id}`}><span className="glyph-play small" /></span>
        </Link></li>)}
      </ul></section> : null}
      {!visible.length ? <p className="empty-state">{d.library.none}</p> : null}
    </div>
  )
}
