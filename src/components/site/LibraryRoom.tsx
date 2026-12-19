import Link from 'next/link'
import { t, type Locale } from '@/i18n/dictionary'
import { getSeriesEpisodes } from '@/lib/class-series'
import { formatDate, speakerName } from '@/lib/format'
import { getPayloadClient } from '@/lib/payload'
import { ListeningRoom } from './ListeningRoom'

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
  let episodeNumber: number | undefined
  if (seriesId != null) {
    const episodes = await getSeriesEpisodes(payload, locale, seriesId)
    const index = episodes.findIndex((episode) => episode.recordings.some((r) => r.id === recording.id))
    if (index >= 0) episodeNumber = episodes[index].number ?? index + 1
  }
  const item = {
    id: recording.id,
    title: recording.title,
    teacher: speakerName(recording),
    date: formatDate(recording.publishedAt, locale),
    duration: recording.durationSeconds,
    src: `/media/${recording.fileKey.split('/').map(encodeURIComponent).join('/')}`,
    description: recording.description,
    episodeNumber,
    topics: (recording.topics ?? []).flatMap((tp) => typeof tp === 'object' ? [{ slug: tp.slug, name: tp.name }] : []),
  }
  return <div className="wrap library">
    <p><Link className="read-link" href={seriesId != null ? `/${locale}/library/series/${seriesId}` : `/${locale}/library/recordings`}>← {seriesId != null ? d.library.series : d.library.backToRecordings}</Link></p>
    <ListeningRoom key={selectedId} recordings={[item]} initialId={selectedId} locale={locale} autoStart={autoStart} />
  </div>
}
