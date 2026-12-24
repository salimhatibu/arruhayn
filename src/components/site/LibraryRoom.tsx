import Link from 'next/link'
import { t, type Locale } from '@/i18n/dictionary'
import { getSeriesEpisodes } from '@/lib/class-series'
import { coverImage } from '@/lib/cover'
import { recordingDownloadHref, recordingSrc } from '@/lib/download'
import { calmTitle, formatDate, speakerName } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'
import { ListeningRoom } from './ListeningRoom'

type Neighbour = { id: number; label: string }

export async function LibraryRoom({ locale, selectedId, autoStart = false }: { locale: Locale; selectedId: number; autoStart?: boolean }) {
  const d = t(locale)
  const payload = await getPayloadClient()
  const found = await payload.find({
    collection: 'recordings', locale,
    where: { and: [{ id: { equals: selectedId } }, { status: { equals: 'published' } }] },
    limit: 1, depth: 2,
  })
  const recording = found.docs[0]
  if (!recording) return <p className="empty-state">{d.library.none}</p>
  const cls = typeof recording.class === 'object' ? recording.class : null
  const ownSeries = typeof recording.series === 'object' ? recording.series?.id : recording.series
  const inheritedSeries = typeof cls?.series === 'object' ? cls.series?.id : cls?.series
  const seriesId = ownSeries ?? inheritedSeries
  const series = typeof recording.series === 'object' && recording.series ? recording.series : typeof cls?.series === 'object' ? cls?.series : null
  let episodeNumber: number | undefined
  let previous: Neighbour | undefined
  let next: Neighbour | undefined
  if (seriesId != null) {
    const episodes = await getSeriesEpisodes(payload, locale, seriesId)
    const index = episodes.findIndex((episode) => episode.recordings.some((r) => r.id === recording.id))
    if (index >= 0) episodeNumber = episodes[index].number ?? index + 1
    // Every recording of the series in listening order, so an episode in two parts plays through both.
    const all = episodes.flatMap((episode, i) => episode.recordings.map((r, part) => ({
      id: r.id,
      label: [d.library.episode(episode.number ?? i + 1), episode.recordings.length > 1 ? d.library.part(part + 1) : null].filter(Boolean).join(' · '),
    })))
    const at = all.findIndex((r) => r.id === recording.id)
    if (at >= 0) [previous, next] = [all[at - 1], all[at + 1]]
  }
  const title = calmTitle(recording.title)
  const item = {
    id: recording.id,
    title,
    series: series?.title ? calmTitle(series.title) : undefined,
    artwork: coverImage(series?.cover as never),
    previous,
    next,
    teacher: speakerName(recording),
    date: formatDate(recording.publishedAt, locale),
    duration: recording.durationSeconds,
    src: recordingSrc(recording.fileKey),
    download: recordingDownloadHref(recording.fileKey, [title, episodeNumber != null ? d.library.episode(episodeNumber) : null]),
    sizeBytes: recording.sizeBytes,
    description: recording.description,
    episodeNumber,
    topics: (recording.topics ?? []).flatMap((tp) => typeof tp === 'object' ? [{ slug: tp.slug, name: tp.name }] : []),
  }
  return <div className="wrap library">
    <p><Link className="read-link" href={seriesId != null ? `/${locale}/library/series/${seriesId}` : `/${locale}/library/recordings`}>{locale === 'ar' ? '→' : '←'} {seriesId != null ? d.library.series : d.library.backToRecordings}</Link></p>
    <ListeningRoom key={selectedId} recordings={[item]} initialId={selectedId} locale={locale} autoStart={autoStart} />
  </div>
}
