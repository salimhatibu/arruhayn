import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { LocalTime } from '@/components/site/LocalTime'
import { t, type Locale } from '@/i18n/dictionary'
import { getSeriesEpisodes } from '@/lib/class-series'
import { speakerName, textDir } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale; id: string }> }
const getSeries = cache(async (locale: Locale, id: number) => {
  const payload = await getPayloadClient()
  return payload.findByID({ collection: 'class-series', locale, id, depth: 0, disableErrors: true })
})

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params
  const series = /^\d+$/.test(id) ? await getSeries(locale, Number(id)) : null
  return series ? { title: series.title, description: series.description ?? undefined } : {}
}

export default async function SeriesDetailPage({ params }: Props) {
  const { locale, id } = await params
  const series = /^\d+$/.test(id) ? await getSeries(locale, Number(id)) : null
  if (!series) notFound()
  const L = t(locale).library
  const payload = await getPayloadClient()
  const episodes = await getSeriesEpisodes(payload, locale, series.id)
  return (
    <div className="wrap reading">
      <p><Link href={`/${locale}/library/series`}>← {L.backToSeries}</Link></p>
      <h1 {...textDir(series.title, locale)}>{series.title}</h1>
      {series.description ? <p className="muted" {...textDir(series.description, locale)}>{series.description}</p> : null}
      {episodes.length ? (
        <ol className="list">
          {episodes.map((episode) => {
            const cls = episode.class
            const first = episode.recordings[0]
            const title = cls?.title ?? first.title
            const speaker = cls ? speakerName(cls) : speakerName(first)
            return (
              <li key={cls ? `class-${cls.id}` : `recording-${first.id}`}>
                {episode.number != null ? <p className="section-kicker">{L.episode(episode.number)}</p> : null}
                <h2 {...textDir(title, locale)}>{title}</h2>
                <div className="meta">
                  {speaker ? <span {...textDir(speaker, locale)}>{speaker}</span> : null}
                  {cls ? <span><LocalTime value={cls.startsAt} locale={locale} /></span> : null}
                </div>
                {cls ? <p><Link href={`/${locale}/live/${cls.id}`}>{L.classPage} →</Link></p> : null}
                {episode.recordings.map((r) => (
                  <p key={r.id}><Link href={`/${locale}/library/${r.id}`}>{L.recording}{episode.recordings.length > 1 ? `: ${r.title}` : ''} →</Link></p>
                ))}
              </li>
            )
          })}
        </ol>
      ) : <p className="empty-state">{L.episodesNone}</p>}
    </div>
  )
}
