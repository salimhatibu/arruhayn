'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { post } from '@/components/readiness/post'

// Consent before anything is collected. Every box is required.
export function MmStartForm({ home, consents }: { home: string; consents: { key: string; label: string }[] }) {
  const router = useRouter()
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const all = consents.every((c) => ticked[c.key])
  return (
    <form
      className="stack"
      style={{ marginTop: '1.5rem' }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (!all) return setError('Tick every box to continue.')
        setBusy(true)
        const res = await post('/svc/matchmaking/profile', { action: 'start', consents: ticked })
        setBusy(false)
        if (!res.ok) return setError(res.data.error ?? 'Something went wrong. Please try again.')
        router.push(home)
        router.refresh()
      }}
    >
      <fieldset className="card rd-fieldset">
        <legend>Your consent</legend>
        {consents.map((c) => (
          <label key={c.key} className="rd-check">
            <input type="checkbox" checked={Boolean(ticked[c.key])} onChange={(e) => setTicked({ ...ticked, [c.key]: e.target.checked })} />
            <span>{c.label}</span>
          </label>
        ))}
      </fieldset>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <button className="btn" type="submit" disabled={busy || !all}>
          {busy ? 'Saving…' : 'Agree and continue'}
        </button>
      </div>
    </form>
  )
}
