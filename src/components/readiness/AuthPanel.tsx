'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

import { Turnstile } from '@/components/site/Turnstile'
import type { Locale } from '@/i18n/dictionary'

import { BASE, post } from './post'

type Mode = 'signup' | 'login' | 'forgot'

// Sign up, sign in, or ask for a password reset.
export function AuthPanel({ locale, siteKey, canReset }: { locale: Locale; siteKey: string; canReset: boolean }) {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('signup')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [token, setToken] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    const res = await post('/svc/readiness/account', { action: mode, email, password, displayName, token })
    setBusy(false)
    if (!res.ok) return setError(res.data.error ?? 'Something went wrong. Please try again.')
    if (mode === 'forgot') return setDone('If that email has an account, a reset link is on its way. It works for one hour.')
    router.push(mode === 'signup' ? `${BASE(locale)}/start` : BASE(locale))
    router.refresh()
  }

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      className={`btn small ${mode === m ? '' : 'secondary'}`}
      aria-pressed={mode === m}
      onClick={() => {
        setMode(m)
        setError('')
        setDone('')
      }}
    >
      {label}
    </button>
  )

  return (
    <div className="card" style={{ marginTop: '1.5rem' }}>
      <div className="rd-tabs" role="group" aria-label="Account">
        {tab('signup', 'Create an account')}
        {tab('login', 'Sign in')}
        {canReset ? tab('forgot', 'Forgot password') : null}
      </div>
      {done ? (
        <p className="notice" role="status">
          {done}
        </p>
      ) : (
        <form onSubmit={submit} noValidate>
          {mode === 'signup' ? (
            <div className="field">
              <label htmlFor="rd-name">Display name</label>
              <input id="rd-name" type="text" autoComplete="nickname" maxLength={80} value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
              <p className="help">Any name you like. Your full name is asked later and is seen only by the facilitators.</p>
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="rd-email">Email</label>
            <input id="rd-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          {mode !== 'forgot' ? (
            <div className="field">
              <label htmlFor="rd-password">Password</label>
              <input
                id="rd-password"
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              {mode === 'signup' ? <p className="help">At least 10 characters.</p> : null}
            </div>
          ) : null}
          {mode !== 'login' ? <Turnstile siteKey={siteKey} onToken={setToken} locale={locale} /> : null}
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="btn" type="submit" disabled={busy} style={{ marginTop: '1rem' }}>
            {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'login' ? 'Sign in' : 'Send reset link'}
          </button>
        </form>
      )}
    </div>
  )
}
