import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { cache } from 'react'

import { SeriesEpisodes } from '@/components/site/SeriesEpisodes'
import { t, type Locale } from '@/i18n/dictionary'
import { getSeriesEpisodes } from '@/lib/class-series'
import { recordingDownloadHref } from '@/lib/download'
import { calmTitle, formatDate, repeatsTitle, speakerName, textDir } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'

type Props = { params: Promise<{ locale: Locale; id: string }> }
const getSeries = cache(async (locale: Locale, id: number) => {
  const payload = await getPayloadClient()
  return payload.findByID({ collection: 'class-series', locale, id, depth: 0, disableErrors: true })
})

// An episode's title when it says more than the name of the series.
const ownTitle = (title: string | undefined, series: string) =>
  title && !repeatsTitle(title, series) && !repeatsTitle(series, title) ? calmTitle(title) : undefined

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = await params
  const series = /^\d+$/.test(id) ? await getSeries(locale, Number(id)) : null
  return series ? { title: calmTitle(series.title), description: series.description ?? undefined } : {}
}

export default async function SeriesDetailPage({ params }: Props) {
  const { locale, id } = await params
  const series = /^\d+$/.test(id) ? await getSeries(locale, Number(id)) : null
  if (!series) notFound()
  const L = t(locale).library
  const payload = await getPayloadClient()
  const episodes = await getSeriesEpisodes(payload, locale, series.id)
  const speakers = [...new Set(episodes.flatMap((episode) => {
    const name = (episode.class && speakerName(episode.class)) || (episode.recordings[0] && speakerName(episode.recordings[0]))
    return name ? [name] : []
  }))]
  return (
    <div className="wrap reading">
      <p><Link href={`/${locale}/library/recordings`}>{locale === 'ar' ? '→' : '←'} {L.backToRecordings}</Link></p>
      <header className="series-heading">
        <h1 {...textDir(series.title, locale)}>{calmTitle(series.title)}</h1>
        {speakers.length ? <p className="series-speakers" {...textDir(speakers.join(' · '), locale)}>{speakers.join(' · ')}</p> : null}
      </header>
      {episodes.length ? (
        <SeriesEpisodes locale={locale} seriesId={series.id} episodes={episodes.map((episode, index) => ({
          key: episode.class ? `class-${episode.class.id}` : `recording-${episode.recordings[0].id}`,
          number: episode.number ?? index + 1,
          classId: episode.class?.id,
          title: ownTitle(episode.class?.title ?? episode.recordings[0]?.title, series.title),
          date: formatDate(episode.date, locale),
          recordings: episode.recordings.map((recording, part) => ({
            id: recording.id,
            duration: recording.durationSeconds,
            sizeBytes: recording.sizeBytes,
            download: recordingDownloadHref(recording.fileKey, [calmTitle(series.title), L.episode(episode.number ?? index + 1), episode.recordings.length > 1 ? L.part(part + 1) : null]),
          })),
        }))} />
      ) : <p className="empty-state">{L.episodesNone}</p>}
    </div>
  )
}
