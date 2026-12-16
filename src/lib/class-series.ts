import type { Payload } from 'payload'

import type { Locale } from '@/i18n/dictionary'
import type { Class, Recording } from '@/payload-types'

const relationId = (value: number | { id: number } | null | undefined): number | null | undefined =>
  typeof value === 'number' ? value : value?.id

export type SeriesEpisode = {
  class?: Class
  recordings: Recording[]
  number: number | null
  date: string
}

// A recording without its own series follows the series of its linked live class.
export function seriesEpisodes(seriesId: number, classes: Class[], recordings: Recording[]): SeriesEpisode[] {
  const classesById = new Map(classes.filter((c) => c.status !== 'cancelled').map((c) => [c.id, c]))
  const episodes = new Map<number, SeriesEpisode>()
  for (const c of classesById.values()) {
    if (relationId(c.series) === seriesId) episodes.set(c.id, { class: c, recordings: [], number: c.episodeNumber ?? null, date: c.startsAt })
  }

  const standalone: SeriesEpisode[] = []
  for (const recording of [...recordings].sort((a, b) => a.id - b.id)) {
    if (recording.status !== 'published') continue
    const cls = classesById.get(relationId(recording.class) ?? -1)
    const recordingSeries = relationId(recording.series) ?? relationId(cls?.series)
    if (recordingSeries !== seriesId) continue
    const classSeries = relationId(cls?.series)
    if (cls && (classSeries == null || classSeries === seriesId)) {
      const episode = episodes.get(cls.id) ?? { class: cls, recordings: [], number: cls.episodeNumber ?? recording.episodeNumber ?? null, date: cls.startsAt }
      episode.recordings.push(recording)
      if (cls.episodeNumber == null && recording.episodeNumber != null) {
        episode.number = Math.min(episode.number ?? recording.episodeNumber, recording.episodeNumber)
      }
      episodes.set(cls.id, episode)
    } else {
      standalone.push({ recordings: [recording], number: recording.episodeNumber ?? null, date: recording.publishedAt ?? recording.createdAt })
    }
  }
  return [...episodes.values(), ...standalone].sort((a, b) =>
    (a.number ?? Number.POSITIVE_INFINITY) - (b.number ?? Number.POSITIVE_INFINITY) ||
    a.date.localeCompare(b.date) ||
    (a.class ? a.class.id * 2 : a.recordings[0].id * 2 + 1) -
      (b.class ? b.class.id * 2 : b.recordings[0].id * 2 + 1),
  )
}

export async function getSeriesEpisodes(payload: Payload, locale: Locale, seriesId: number): Promise<SeriesEpisode[]> {
  const [seriesClasses, seriesRecordings] = await Promise.all([
    payload.find({ collection: 'classes', locale, where: { and: [{ series: { equals: seriesId } }, { status: { not_equals: 'cancelled' } }] }, pagination: false, depth: 1 }),
    payload.find({ collection: 'recordings', locale, where: { and: [{ series: { equals: seriesId } }, { status: { equals: 'published' } }] }, pagination: false, depth: 1 }),
  ])
  const classIds = seriesClasses.docs.map((c) => c.id)
  const otherClassIds = [...new Set(seriesRecordings.docs.map((r) => relationId(r.class)).filter((id): id is number => id != null && !classIds.includes(id)))]
  // Payload expands each relationship ID into two SQL parameters.
  const chunks = (ids: number[]) => Array.from({ length: Math.ceil(ids.length / 40) }, (_, i) => ids.slice(i * 40, (i + 1) * 40))
  const [linkedClasses, linkedRecordings] = await Promise.all([
    Promise.all(chunks(otherClassIds).map((ids) => payload.find({ collection: 'classes', locale, where: { and: [{ id: { in: ids } }, { status: { not_equals: 'cancelled' } }] }, pagination: false, depth: 1 }))),
    Promise.all(chunks(classIds).map((ids) => payload.find({ collection: 'recordings', locale, where: { and: [{ class: { in: ids } }, { status: { equals: 'published' } }] }, pagination: false, depth: 1 }))),
  ])
  const recordings = new Map([...seriesRecordings.docs, ...linkedRecordings.flatMap((result) => result.docs)].map((r) => [r.id, r]))
  return seriesEpisodes(seriesId, [...seriesClasses.docs, ...linkedClasses.flatMap((result) => result.docs)], [...recordings.values()])
}
