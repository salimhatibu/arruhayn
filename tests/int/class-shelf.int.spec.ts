import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ClassShelf } from '@/components/site/ClassShelf'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('class shelf', () => {
  it('navigates, opens episode links, and supports keyboard navigation', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    Element.prototype.scrollTo = vi.fn()
    render(createElement(ClassShelf, {
      locale: 'en', label: 'Classes',
      items: [
        { id: 'a', title: 'First lesson', cover: '/media/cover.png', links: [{ href: '/en/library/1', label: 'Listen' }] },
        { id: 'b', title: 'Second lesson', links: [{ href: '/en/live/2', label: 'Open class' }] },
      ],
    }))
    expect(screen.getByRole('button', { name: 'First lesson' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Explore' }))
    expect(screen.getByRole('link', { name: /Listen/ }).getAttribute('href')).toBe('/en/library/1')
    fireEvent.click(screen.getByRole('button', { name: 'Next class' }))
    expect(screen.getByRole('button', { name: 'Second lesson' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: 'Explore' }))
    expect(screen.getByRole('link', { name: /Open class/ }).getAttribute('href')).toBe('/en/live/2')
    fireEvent.keyDown(screen.getByRole('button', { name: 'Second lesson' }), { key: 'ArrowLeft' })
    expect(screen.getByRole('button', { name: 'First lesson' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('links straight to single destinations and exposes every action for multi-part episodes', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    Element.prototype.scrollTo = vi.fn()
    render(createElement(ClassShelf, {
      locale: 'en', label: 'Episodes', directLinks: true,
      items: [
        { id: 'a', title: 'First episode', links: [{ href: '/en/library/1', label: 'Listen to recording' }] },
        { id: 'b', title: 'Second episode', links: [{ href: '/en/library/2', label: 'Part one' }, { href: '/en/library/3', label: 'Part two' }, { href: '/en/live/2', label: 'Class page' }] },
        { id: 'c', title: 'Third episode', links: [{ href: '/en/library/4', label: 'Listen to recording', primary: true }, { href: '/en/live/3', label: 'Class page' }] },
        { id: 'd', title: 'Fourth episode', links: [{ href: '/en/live/4', label: 'Class page' }] },
      ],
    }))
    expect(screen.getByRole('link', { name: 'First episode: Listen to recording' }).getAttribute('href')).toBe('/en/library/1')
    expect(screen.getByRole('link', { name: 'Listen to recording' }).getAttribute('href')).toBe('/en/library/1')
    expect(screen.queryByRole('button', { name: 'Explore' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Second episode' }))
    expect(screen.getByRole('link', { name: 'Part one' }).getAttribute('href')).toBe('/en/library/2')
    expect(screen.getByRole('link', { name: 'Part two' }).getAttribute('href')).toBe('/en/library/3')
    expect(screen.getByRole('link', { name: 'Class page' }).getAttribute('href')).toBe('/en/live/2')
    expect(screen.getByRole('link', { name: 'Third episode: Listen to recording' }).getAttribute('href')).toBe('/en/library/4')
    expect(screen.getByRole('link', { name: 'Fourth episode: Class page' }).getAttribute('href')).toBe('/en/live/4')
  })
})
