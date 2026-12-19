import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SeriesEpisodes, type SeriesEpisodeItem } from '@/components/site/SeriesEpisodes'
import { ListeningRoom } from '@/components/site/ListeningRoom'

const episodes: SeriesEpisodeItem[] = [
  { key: 'recording-1', number: 1, recordings: [{ id: 1, duration: 100 }] },
  { key: 'class-2', number: 2, classId: 2, recordings: [{ id: 2, duration: 100 }, { id: 3, duration: 100 }] },
  { key: 'class-3', number: 3, classId: 3, recordings: [] },
]

beforeEach(() => localStorage.clear())
afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('series progress', () => {
  it('updates from playback positions and completion events, including multipart episodes', () => {
    render(createElement(SeriesEpisodes, { seriesId: 7, episodes, locale: 'en' }))
    const bar = screen.getByRole('progressbar', { name: 'Series progress' })
    expect(bar.getAttribute('value')).toBe('0')
    act(() => {
      localStorage.setItem('pos:1', '50')
      window.dispatchEvent(new Event('local:pos:1'))
    })
    expect(bar.getAttribute('value')).toBe('16')
    act(() => {
      localStorage.setItem('done:1', 'true')
      localStorage.setItem('done:2', 'true')
      window.dispatchEvent(new Event('listened'))
    })
    expect(bar.getAttribute('value')).toBe('50')
    expect((screen.getByRole('checkbox', { name: 'Mark episode 1 complete' }) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByRole('checkbox', { name: 'Mark episode 2 complete' }) as HTMLInputElement).checked).toBe(false)
    act(() => {
      localStorage.setItem('done:3', 'true')
      window.dispatchEvent(new Event('listened'))
    })
    expect(bar.getAttribute('value')).toBe('66')
    expect((screen.getByRole('checkbox', { name: 'Mark episode 2 complete' }) as HTMLInputElement).checked).toBe(true)
  })

  it('persists manual completion, allows undo, and keeps saved playback positions', () => {
    localStorage.setItem('pos:1', '50')
    const view = render(createElement(SeriesEpisodes, { seriesId: 7, episodes, locale: 'en' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark episode 3 complete' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark episode 1 complete' }))
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('66')
    view.unmount()
    render(createElement(SeriesEpisodes, { seriesId: 7, episodes, locale: 'en' }))
    expect((screen.getByRole('checkbox', { name: 'Mark episode 3 complete' }) as HTMLInputElement).checked).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark episode 1 complete' }))
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('50')
    expect(localStorage.getItem('pos:1')).toBe('50')
  })

  it('updates when the listening room saves playback and finishes', () => {
    const view = render(createElement('div', null,
      createElement(SeriesEpisodes, { seriesId: 7, episodes, locale: 'en' }),
      createElement(ListeningRoom, { recordings: [{ id: 1, title: 'Lesson', date: '', duration: 100, src: '/audio/1', topics: [] }], locale: 'en' }),
    ))
    const audio = view.container.querySelector('audio')!
    audio.currentTime = 60
    fireEvent.timeUpdate(audio)
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('20')
    fireEvent.ended(audio)
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('33')
    expect((screen.getByRole('checkbox', { name: 'Mark episode 1 complete' }) as HTMLInputElement).checked).toBe(true)
  })

  it('uses the player duration when a recording has no stored duration', () => {
    const withoutDuration: SeriesEpisodeItem[] = [{ key: 'recording-1', number: 1, recordings: [{ id: 1 }] }]
    const view = render(createElement('div', null,
      createElement(SeriesEpisodes, { seriesId: 7, episodes: withoutDuration, locale: 'en' }),
      createElement(ListeningRoom, { recordings: [{ id: 1, title: 'Lesson', date: '', src: '/audio/1', topics: [] }], locale: 'en' }),
    ))
    const audio = view.container.querySelector('audio')!
    Object.defineProperty(audio, 'duration', { value: 100 })
    fireEvent.loadedMetadata(audio)
    audio.currentTime = 25
    fireEvent.timeUpdate(audio)
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('25')
  })

  it('allows automatic completion to be unchecked and reports storage errors', () => {
    localStorage.setItem('done:1', 'true')
    render(createElement(SeriesEpisodes, { seriesId: 7, episodes, locale: 'en' }))
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark episode 1 complete' }))
    expect(localStorage.getItem('done:1')).toBeNull()
    expect((screen.getByRole('checkbox', { name: 'Mark episode 1 complete' }) as HTMLInputElement).checked).toBe(false)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked') })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark episode 3 complete' }))
    expect(screen.getByRole('status').textContent).toContain('cannot be saved')
  })
})
