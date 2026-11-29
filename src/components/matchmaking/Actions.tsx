'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { post } from '@/components/readiness/post'

function useAction(url: string) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [problems, setProblems] = useState<Record<string, Record<string, string>> | null>(null)
  async function run(body: Record<string, unknown>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return false
    setBusy(true)
    setError('')
    const res = await post<{ problems?: Record<string, Record<string, string>> }>(url, body)
    setBusy(false)
    if (!res.ok) {
      setProblems(res.data.problems ?? null)
      setError(res.data.error ?? (res.data.problems ? 'Some parts are not complete yet.' : 'Something went wrong. Please try again.'))
      return false
    }
    router.refresh()
    return true
  }
  return { busy, error, problems, run }
}

const SECTION_NAMES: Record<string, string> = { about: 'About you', wanted: 'What you are looking for', details: 'Matchmaking details', people: 'Wali, masjid and referrals', id: 'ID' }

export function ProfileButton({ action, label, confirmText, kind = 'btn' }: { action: string; label: string; confirmText?: string; kind?: string }) {
  const { busy, error, problems, run } = useAction('/svc/matchmaking/profile')
  return (
    <div>
      <button className={kind} type="button" disabled={busy} onClick={() => run({ action }, confirmText)}>
        {busy ? 'Saving…' : label}
      </button>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {problems ? (
        <ul className="error">
          {Object.entries(problems).map(([k, v]) => (
            <li key={k}>
              {SECTION_NAMES[k] ?? k}: {Object.keys(v).length} to complete
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}

// "Interested" or "Not interested". Neither side ever sees the other's answer.
export function SuggestionAnswer({ id }: { id: number }) {
  const { busy, error, run } = useAction('/svc/matchmaking/respond')
  return (
    <div>
      <div className="rd-actions">
        <button className="btn" type="button" disabled={busy} onClick={() => run({ suggestion: id, decision: 'interested' })}>
          Interested
        </button>
        <button
          className="btn secondary"
          type="button"
          disabled={busy}
          onClick={() => run({ suggestion: id, decision: 'declined' }, 'Say "Not interested"? This suggestion will not be shown to you again.')}
        >
          Not interested
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}

export function WaliDecision({ token }: { token: string }) {
  const { busy, error, run } = useAction('/svc/matchmaking/wali')
  return (
    <div>
      <div className="rd-actions">
        <button
          className="btn"
          type="button"
          disabled={busy}
          onClick={() => run({ token, action: 'agree' }, 'Agree to this match? The supervised match room opens for both families.')}
        >
          I agree to proceed
        </button>
        <button className="btn secondary" type="button" disabled={busy} onClick={() => run({ token, action: 'decline' }, 'Decline this match? It ends here, and they are not suggested to each other again.')}>
          I decline
        </button>
      </div>
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}
