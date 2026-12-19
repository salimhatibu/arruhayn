import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'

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
      <p><Link href={`/${locale}/library/recordings`}>← {L.backToRecordings}</Link></p>
      <h1 {...textDir(series.title, locale)}>{series.title}</h1>
      {episodes.length ? (
        <ol className="series-episodes">
          {episodes.map((episode, index) => {
            const cls = episode.class
            const first = episode.recordings[0]
            const speaker = (cls && speakerName(cls)) || (first && speakerName(first))
            const primaryHref = cls && !first ? `/${locale}/live/${cls.id}` : `/${locale}/library/${first.id}?play=1`
            return (
              <li className="series-episode" key={cls ? `class-${cls.id}` : `recording-${first.id}`}>
                <Link className="series-episode-main" href={primaryHref}>
                  <span className="series-episode-number">{L.episode(episode.number ?? index + 1)}</span>
                  {speaker ? <span className="series-episode-speaker" {...textDir(speaker, locale)}>{speaker}</span> : null}
                  {first ? <span {...textDir(first.title, locale)}>{first.title}</span> : null}
                  <span className="series-episode-action">{first ? L.play : L.classPage} <span aria-hidden="true">{first ? '▶' : '→'}</span></span>
                </Link>
                {episode.recordings.length > 1 || (cls && first) ? (
                  <div className="series-episode-extra">
                    {episode.recordings.slice(1).map((recording) => (
                      <Link key={recording.id} href={`/${locale}/library/${recording.id}?play=1`}>{L.play}: <span {...textDir(recording.title, locale)}>{recording.title}</span></Link>
                    ))}
                    {cls && first ? <Link href={`/${locale}/live/${cls.id}`}>{L.classPage}</Link> : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ol>
      ) : <p className="empty-state">{L.episodesNone}</p>}
    </div>
  )
}
