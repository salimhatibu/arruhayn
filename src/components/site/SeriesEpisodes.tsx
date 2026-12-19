'use client'

import Link from 'next/link'
import { useCallback, useState, useSyncExternalStore } from 'react'

import { t, type Locale } from '@/i18n/dictionary'

export type SeriesEpisodeItem = {
  key: string
  number: number
  classId?: number
  recordings: { id: number; duration?: number | null }[]
}

const changeEvent = 'series-progress'

export function SeriesEpisodes({ seriesId, episodes, locale }: { seriesId: number; episodes: SeriesEpisodeItem[]; locale: Locale }) {
  const L = t(locale).library
  const [storageUnavailable, setStorageUnavailable] = useState(false)
  const subscribe = useCallback((onChange: () => void) => {
    const events = ['storage', 'listened', changeEvent, ...episodes.flatMap((episode) => episode.recordings.flatMap((recording) => [`local:pos:${recording.id}`, `local:duration:${recording.id}`]))]
    for (const event of events) window.addEventListener(event, onChange)
    return () => { for (const event of events) window.removeEventListener(event, onChange) }
  }, [episodes])
  const snapshot = useCallback(() => {
    try {
      return JSON.stringify(episodes.map((episode) => ({
        manual: localStorage.getItem(`series-done:${seriesId}:${episode.key}`) === 'true',
        recordings: episode.recordings.map((recording) => ({
          done: localStorage.getItem(`done:${recording.id}`) === 'true',
          position: Number(localStorage.getItem(`pos:${recording.id}`)) || 0,
          duration: Number(localStorage.getItem(`duration:${recording.id}`)) || 0,
        })),
      })))
    } catch {
      return 'unavailable'
    }
  }, [episodes, seriesId])
  const raw = useSyncExternalStore(subscribe, snapshot, () => '')
  const states: { manual: boolean; recordings: { done: boolean; position: number; duration: number }[] }[] = raw && raw !== 'unavailable' ? JSON.parse(raw) : []
  const progress = episodes.map((episode, index) => {
    const state = states[index]
    const checked = Boolean(state?.manual || (episode.recordings.length && state?.recordings.every((recording) => recording.done)))
    if (checked) return { checked, fraction: 1 }
    if (!episode.recordings.length) return { checked, fraction: 0 }
    const fraction = episode.recordings.reduce((sum, recording, i) => {
      const saved = state?.recordings[i]
      if (saved?.done) return sum + 1
      const duration = saved?.duration || recording.duration || 0
      return sum + (saved && Number.isFinite(duration) && duration > 0 && Number.isFinite(saved.position) ? Math.max(0, Math.min(1, saved.position / duration)) : 0)
    }, 0) / episode.recordings.length
    return { checked, fraction: Math.min(fraction, 0.999) }
  })
  const percentage = Math.floor(100 * progress.reduce((sum, item) => sum + item.fraction, 0) / episodes.length)

  function setComplete(episode: SeriesEpisodeItem, checked: boolean) {
    try {
      const key = `series-done:${seriesId}:${episode.key}`
      if (checked) localStorage.setItem(key, 'true')
      else {
        localStorage.removeItem(key)
        for (const recording of episode.recordings) localStorage.removeItem(`done:${recording.id}`)
      }
      window.dispatchEvent(new Event(changeEvent))
      window.dispatchEvent(new Event('listened'))
      setStorageUnavailable(false)
    } catch {
      setStorageUnavailable(true)
    }
  }

  return <>
    <div className="series-progress">
      <div className="series-progress-heading"><span>{L.seriesProgress}</span><span>{percentage}%</span></div>
      <progress value={percentage} max={100} aria-label={L.seriesProgress} />
      <p>{L.seriesProgressNotice}</p>
      {storageUnavailable || raw === 'unavailable' ? <p role="status">{L.storageUnavailable}</p> : null}
    </div>
    <ol className="series-episodes">
      {episodes.map((episode, index) => {
        const first = episode.recordings[0]
        const primaryHref = first ? `/${locale}/library/${first.id}?play=1` : `/${locale}/live/${episode.classId}`
        return <li className="series-episode" key={episode.key}>
          <div className="series-episode-row">
            <input type="checkbox" checked={progress[index].checked} onChange={(event) => setComplete(episode, event.target.checked)} aria-label={L.markEpisodeComplete(episode.number)} />
            <Link className="series-episode-main" href={primaryHref}>
              <span className="series-episode-number">{L.episode(episode.number)}</span>
              <span className="series-episode-action">{first ? L.play : L.classPage} <span aria-hidden="true">{first ? '▶' : '→'}</span></span>
            </Link>
          </div>
          {episode.recordings.length > 1 || (episode.classId && first) ? <div className="series-episode-extra">
            {episode.recordings.slice(1).map((recording, i) => <Link key={recording.id} href={`/${locale}/library/${recording.id}?play=1`}>{L.playPart(i + 2)}</Link>)}
            {episode.classId && first ? <Link href={`/${locale}/live/${episode.classId}`}>{L.classPage}</Link> : null}
          </div> : null}
        </li>
      })}
    </ol>
  </>
}
