'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

import type { Option } from '@/readiness/bank'

import { post } from './post'

// "I have read these corrections": opens the next module.
export function Acknowledge({ moduleId, next }: { moduleId: string; next?: string }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <div>
      <button
        className="btn"
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          const res = await post('/svc/readiness/progress', { action: 'acknowledge', module: moduleId })
          setBusy(false)
          if (!res.ok) return setError(res.data.error ?? 'Please try again.')
          if (next) router.push(next)
          router.refresh()
        }}
      >
        {busy ? 'Saving…' : 'I have read these corrections'}
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  )
}

// A second attempt at a knowledge question, after reading its correction.
export function Reanswer({ moduleId, itemId, options }: { moduleId: string; itemId: string; options: Option[] }) {
  const router = useRouter()
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!value) return setError('Choose an answer.')
    setBusy(true)
    const res = await post('/svc/readiness/progress', { action: 'reanswer', module: moduleId, item: itemId, value })
    setBusy(false)
    if (!res.ok) return setError(res.data.error ?? 'Please try again.')
    router.refresh()
  }
  return (
    <form onSubmit={submit} className="rd-reanswer">
      <p className="rd-q">Answer again (once):</p>
      <div className="rd-options">
        {options.map((o) => (
          <label key={o.value} className="rd-option">
            <input type="radio" name={`re-${itemId}`} checked={value === o.value} onChange={() => setValue(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn small" type="submit" disabled={busy}>
        {busy ? 'Checking…' : 'Check my answer'}
      </button>
    </form>
  )
}

// Download, sign out, and delete the account.
export function AccountActions({ home }: { home: string }) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function signOut() {
    await post('/svc/readiness/account', { action: 'logout' })
    router.push(home)
    router.refresh()
  }
  async function remove(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await post('/svc/readiness/account', { action: 'delete', password })
    setBusy(false)
    if (!res.ok) return setError(res.data.error ?? 'Please try again.')
    router.push(home)
    router.refresh()
  }

  return (
    <div className="stack">
      <div className="rd-actions">
        {/* A file download from a route handler, not a page, so a plain link is right. */}
        <a className="btn secondary small" href="/svc/readiness/export" download>
          Download my data
        </a>
        <button className="btn secondary small" type="button" onClick={signOut}>
          Sign out
        </button>
        <button className="btn ghost small" type="button" onClick={() => setConfirming(!confirming)}>
          Delete my account
        </button>
      </div>
      {confirming ? (
        <form onSubmit={remove} className="card">
          <p>
            This deletes your account and every answer, straight away. It cannot be undone. Enter your password to confirm.
          </p>
          <div className="field">
            <label htmlFor="rd-del-pass">Password</label>
            <input id="rd-del-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error ? <p className="error">{error}</p> : null}
          <button className="btn danger" type="submit" disabled={busy} style={{ marginTop: '1rem' }}>
            {busy ? 'Deleting…' : 'Delete everything'}
          </button>
        </form>
      ) : null}
    </div>
  )
}

export function ResetForm({ token, home }: { token: string; home: string }) {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    const res = await post('/svc/readiness/account', { action: 'reset', t: token, password })
    setBusy(false)
    if (!res.ok) return setError(res.data.error ?? 'Please try again.')
    router.push(home)
    router.refresh()
  }
  return (
    <form onSubmit={submit} className="card" style={{ marginTop: '1.5rem' }}>
      <div className="field">
        <label htmlFor="rd-new-pass">New password</label>
        <input id="rd-new-pass" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <p className="help">At least 10 characters. This signs you out everywhere else.</p>
      </div>
      {error ? <p className="error">{error}</p> : null}
      <button className="btn" type="submit" disabled={busy} style={{ marginTop: '1rem' }}>
        {busy ? 'Saving…' : 'Set new password'}
      </button>
    </form>
  )
}
