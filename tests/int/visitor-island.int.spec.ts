import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { VisitorIsland } from '@/components/site/VisitorIsland'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('visitor island', () => {
  it('only shows the indicator when another browser is present', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(Response.json({ live: 1 }))
      .mockResolvedValueOnce(Response.json({ live: 2 }))
    vi.stubGlobal('fetch', fetcher)
    render(createElement(VisitorIsland, { locale: 'en' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
    expect(screen.queryByText('1 browsing now')).toBeNull()
    fireEvent(document, new Event('visibilitychange'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('2 browsing now'))
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('does not send heartbeats from automated browsers', () => {
    vi.stubGlobal('navigator', { webdriver: true })
    const fetcher = vi.fn()
    vi.stubGlobal('fetch', fetcher)
    render(createElement(VisitorIsland, { locale: 'en' }))
    expect(fetcher).not.toHaveBeenCalled()
  })
})
