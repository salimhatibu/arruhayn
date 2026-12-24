import type { Metadata } from 'next'

import Link from 'next/link'
import { redirect } from 'next/navigation'
import { LocalTime } from '@/components/site/LocalTime'
import { PageHead } from '@/components/site/PageHead'
import { t, type Locale } from '@/i18n/dictionary'
import { calmTitle, speakerName, textDir } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale }>; searchParams: Promise<{ topic?: string }> }

const pendingSince = () => new Date(Date.now() - 3 * 3600_000).toISOString()

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params
  return {
    title: t(locale).library.title,
  }
}

export default async function LibraryPage({ params, searchParams }: Props) {
  const { locale } = await params
  const { topic } = await searchParams
  if (topic) redirect(`/${locale}/library/recordings?topic=${encodeURIComponent(topic)}`)
  const d = t(locale)
  const payload = await getPayloadClient()
  const [live, scheduled, recordings] = await Promise.all([
    payload.find({ collection: 'classes', locale, where: { status: { equals: 'live' } }, sort: 'startsAt', depth: 1, pagination: false }),
    payload.find({ collection: 'classes', locale, where: { and: [{ status: { equals: 'scheduled' } }, { startsAt: { greater_than: pendingSince() } }] }, sort: 'startsAt', depth: 1, pagination: false }),
    payload.find({ collection: 'recordings', locale, where: { status: { equals: 'published' } }, sort: '-publishedAt', depth: 1, limit: 3 }),
  ])
  return (
    <div className="wrap duroos">
      <PageHead locale={locale} section="library" title={d.nav.library} deck={d.live.intro} />
      <section className="duroos-section">
        <div className="duroos-section-head"><div><p className="section-kicker">{d.live.upcoming}</p><h2>{d.live.title}</h2></div><Link className="read-link" href={`/${locale}/calendar`}>{d.calendar.title} →</Link></div>
        {live.docs.length || scheduled.docs.length ? (
          <ul className="duroos-list">
            {[...live.docs, ...scheduled.docs].map((c) => (
              <li key={c.id}><Link href={`/${locale}/live/${c.id}`} className="duroos-row">
                <span><strong {...textDir(c.title, locale)}>{c.title}</strong><small>{speakerName(c)}{speakerName(c) ? ' · ' : ''}<LocalTime value={c.startsAt} locale={locale} /></small></span>
                <span className="duroos-row-action">{c.status === 'live' ? d.liveNow : d.live.upcoming} →</span>
              </Link></li>
            ))}
          </ul>
        ) : <p className="empty-state">{d.live.none}</p>}
      </section>
      <section className="duroos-section">
        <div className="duroos-section-head"><div><p className="section-kicker">{d.library.kicker}</p><h2>{d.library.collection}</h2></div><Link className="read-link" href={`/${locale}/library/recordings`}>{d.library.viewRecordings} →</Link></div>
        {recordings.docs.length ? <ul className="duroos-list">{recordings.docs.map((r) => (
          <li key={r.id}><Link href={`/${locale}/library/${r.id}?play=1`} className="duroos-row" data-story>
            <span><strong {...textDir(r.title, locale)}>{calmTitle(r.title)}</strong><small>{[r.episodeNumber != null ? d.library.episode(r.episodeNumber) : null, r.durationSeconds ? d.library.length(Math.round(r.durationSeconds / 60)) : null, speakerName(r)].filter(Boolean).join(' · ')}</small></span>
            <span className="duroos-play" role="img" aria-label={d.library.play} data-carry={`/library/${r.id}`}><span className="glyph-play small" /></span>
          </Link></li>
        ))}</ul> : <p className="empty-state">{d.library.none}</p>}
      </section>
    </div>
  )
}
