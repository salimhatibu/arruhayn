import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ListeningRoom, type RoomRecording } from '@/components/site/ListeningRoom'

const episode = (id: number): RoomRecording => ({
  id, title: `Lesson ${id}`, date: '', duration: 100, src: `/audio/${id}`, episodeNumber: id, topics: [],
})

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('listening room', () => {
  it('resumes each episode independently, including positions near the beginning and end', () => {
    localStorage.setItem('pos:1', JSON.stringify(7))
    localStorage.setItem('pos:2', JSON.stringify(95))
    const first = render(createElement(ListeningRoom, { recordings: [episode(1)], locale: 'en' }))
    const audio = first.container.querySelector('audio')!
    Object.defineProperty(audio, 'duration', { value: 100 })
    fireEvent.loadedMetadata(audio)
    expect(audio.currentTime).toBe(7)
    audio.currentTime = 98
    fireEvent.pause(audio)
    expect(JSON.parse(localStorage.getItem('pos:1')!)).toBe(98)
    first.unmount()

    const second = render(createElement(ListeningRoom, { recordings: [episode(2)], locale: 'en' }))
    const otherAudio = second.container.querySelector('audio')!
    Object.defineProperty(otherAudio, 'duration', { value: 100 })
    fireEvent.loadedMetadata(otherAudio)
    expect(otherAudio.currentTime).toBe(95)
    fireEvent.ended(otherAudio)
    expect(localStorage.getItem('pos:2')).toBeNull()
    expect(JSON.parse(localStorage.getItem('pos:1')!)).toBe(98)
  })

  it('offers a play control when the browser blocks automatic playback', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(new Error('Autoplay blocked'))
    render(createElement(ListeningRoom, { recordings: [episode(1)], locale: 'en', autoStart: true }))
    await waitFor(() => expect(screen.getByText('Press play to start listening.')).toBeTruthy())
    expect(screen.getAllByRole('button', { name: /play/i }).length).toBeGreaterThan(0)
  })

  it('uses the recorded duration and restores position when media duration is infinite', () => {
    localStorage.setItem('pos:1', JSON.stringify(42))
    const view = render(createElement(ListeningRoom, { recordings: [episode(1)], locale: 'en' }))
    const audio = view.container.querySelector('audio')!
    Object.defineProperty(audio, 'duration', { value: Infinity })
    fireEvent.loadedMetadata(audio)
    expect(audio.currentTime).toBe(42)
    expect(screen.getByText('0:42 / 1:40')).toBeTruthy()
    expect(screen.getByRole('slider').getAttribute('max')).toBe('100')
  })

  it('warns when the saved position cannot be written', () => {
    const view = render(createElement(ListeningRoom, { recordings: [episode(1)], locale: 'en' }))
    const audio = view.container.querySelector('audio')!
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage blocked') })
    audio.currentTime = 20
    fireEvent.timeUpdate(audio)
    expect(screen.getByText('Your listening position cannot be saved on this device.')).toBeTruthy()
  })

  it('tells the phone what is playing and offers the episodes either side', () => {
    const handlers = new Map<string, unknown>()
    const session = { metadata: null as { title: string; album: string } | null, setActionHandler: (name: string, handler: unknown) => handlers.set(name, handler), setPositionState: vi.fn() }
    Object.defineProperty(navigator, 'mediaSession', { value: session, configurable: true })
    vi.stubGlobal('MediaMetadata', class { constructor(init: object) { Object.assign(this, init) } })
    const item = { ...episode(2), series: 'A series', previous: { id: 1, label: 'Episode 1' } }
    const view = render(createElement(ListeningRoom, { recordings: [item], locale: 'en' }))
    expect(session.metadata).toMatchObject({ title: 'Episode 2 · Lesson 2', album: 'A series' })
    expect(handlers.get('previoustrack')).toBeTypeOf('function')
    expect(handlers.get('nexttrack')).toBeNull()
    expect(screen.getByRole('link', { name: 'Previous class: Episode 1' }).getAttribute('href')).toBe('/en/library/1?play=1')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Lesson 2')
    view.unmount()
    expect(session.metadata).toBeNull()
    Reflect.deleteProperty(navigator, 'mediaSession')
    vi.unstubAllGlobals()
  })
})
