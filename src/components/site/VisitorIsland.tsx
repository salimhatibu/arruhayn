'use client'

import { useEffect, useState } from 'react'

import { t, type Locale } from '@/i18n/dictionary'

export function VisitorIsland({ locale }: { locale: Locale }) {
  const [live, setLive] = useState<number | null>(null)

  useEffect(() => {
    if (navigator.webdriver) return
    let active = true
    let pending = false
    const heartbeat = async () => {
      if (document.visibilityState !== 'visible' || pending) return
      pending = true
      try {
        const response = await fetch('/svc/presence', { method: 'POST', cache: 'no-store' })
        if (response.status === 204 || response.status === 429) return
        if (!response.ok) throw new Error(`Presence request failed (${response.status})`)
        const result: unknown = await response.json()
        if (active && result && typeof result === 'object' && 'live' in result && typeof result.live === 'number' && Number.isSafeInteger(result.live) && result.live >= 0) {
          setLive(result.live)
        }
      } catch (error) {
        console.warn('Could not update visitor count', error)
      } finally {
        pending = false
      }
    }
    void heartbeat()
    const timer = window.setInterval(heartbeat, 25_000)
    document.addEventListener('visibilitychange', heartbeat)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', heartbeat)
    }
  }, [])

  return (
    <div className="visitor-island-region" role="status" aria-live="polite">
      {live !== null && live >= 2 ? (
        <div className="visitor-island">
          <span className="visitor-island-dot" aria-hidden="true" />
          <span><strong>{new Intl.NumberFormat(locale).format(live)}</strong>{' '}{t(locale).visitors.browsing}</span>
        </div>
      ) : null}
    </div>
  )
}
