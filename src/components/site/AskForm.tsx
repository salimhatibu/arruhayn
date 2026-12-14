'use client'

import Link from 'next/link'
import { useEffect, useState, type FormEvent } from 'react'

import { serverError, t, type Locale } from '@/i18n/dictionary'

import { rememberQuestion } from './MyQuestions'
import { Turnstile } from './Turnstile'

type Similar = { number: number; title: string; question: string }

// Fatwas that already answer what is being written, looked up once the writing pauses.
function useSimilar(question: string, locale: Locale) {
  const [found, setFound] = useState<{ for: string; fatwas: Similar[] }>({ for: '', fatwas: [] })
  const text = question.trim()
  useEffect(() => {
    if (text.length < 25) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const res = await fetch(`/svc/questions/similar?locale=${locale}&q=${encodeURIComponent(text.slice(0, 300))}`, {
        signal: controller.signal,
      }).catch((): null => null)
      const data = res?.ok ? ((await res.json().catch((): null => null)) as { fatwas?: Similar[] } | null) : null
      if (data?.fatwas) setFound({ for: text, fatwas: data.fatwas })
    }, 700)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [text, locale])
  return text.length < 25 || found.for !== text ? [] : found.fatwas
}

function TrackLink({ path, emailed, emailRequested, locale }: { path: string; emailed: boolean; emailRequested: boolean; locale: Locale }) {
  const d = t(locale).ask
  const [copied, setCopied] = useState(false)
  const url = typeof window === 'undefined' ? path : `${window.location.origin}${path}`
  return (
    <div className="notice track-sent" role="status">
      <p>
        <strong>{d.sentTitle}</strong>
      </p>
      <p>{d.trackIntro}</p>
      <div className="track-link">
        <input readOnly value={url} aria-label={d.trackIntro} onFocus={(e) => e.currentTarget.select()} dir="ltr" />
        <button
          type="button"
          className="btn secondary small"
          onClick={() =>
            navigator.clipboard?.writeText(url).then(
              () => setCopied(true),
              () => {},
            )
          }
        >
          {copied ? d.copied : d.copy}
        </button>
        <Link className="btn small" href={path}>
          {d.open}
        </Link>
      </div>
      {emailed ? <p className="small">{d.trackEmail}</p> : null}
      {emailRequested && !emailed ? <p className="small">{d.trackEmailFailed}</p> : null}
    </div>
  )
}

export function AskForm({ locale, siteKey }: { locale: Locale; siteKey: string }) {
  const d = t(locale).ask
  const [question, setQuestion] = useState('')
  const [language, setLanguage] = useState<Locale>(locale)
  const [email, setEmail] = useState('')
  const [token, setToken] = useState('')
  const [checkRound, setCheckRound] = useState(0)
  const [error, setError] = useState('')
  const [emailError, setEmailError] = useState('')
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [sent, setSent] = useState<{ track: string; emailed: boolean } | null>(null)
  const similar = useSimilar(question, locale)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setEmailError('')
    if (question.trim().length < 20) return setError(d.tooShort)
    if (email.trim() && (email.trim().length > 254 || !/^\S+@\S+\.\S+$/.test(email.trim()))) return setEmailError(t(locale).errors.invalidEmail)
    if (!token) return setError(t(locale).errors.botCheck)
    setState('busy')
    const res = await fetch('/svc/questions', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, language, email, token, locale }),
    }).catch((): null => null)
    if (!res?.ok) {
      setState('idle')
      setCheckRound((n) => n + 1)
      const data = (await res?.json().catch(() => ({}))) as { error?: string; code?: string } | undefined
      if (data?.code === 'invalidEmail') return setEmailError(serverError(locale, data, d.failed))
      return setError(serverError(locale, data, d.failed))
    }
    const data = (await res.json().catch(() => ({}))) as { track?: string; emailed?: boolean }
    if (data.track) {
      rememberQuestion({ path: data.track, excerpt: question.trim().slice(0, 120), at: new Date().toISOString() })
      setSent({ track: data.track, emailed: Boolean(data.emailed) })
    }
    setState('sent')
  }

  if (state === 'sent') return sent ? <TrackLink path={sent.track} emailed={sent.emailed} emailRequested={Boolean(email.trim())} locale={locale} /> : <p className="notice" role="status">{d.sent}</p>

  return (
    <form onSubmit={submit} noValidate className="card" style={{ marginTop: '1.5rem' }}>
      <div className="field">
        <label htmlFor="ask-question">{d.question}</label>
        <textarea
          id="ask-question"
          value={question}
          maxLength={4000}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'ask-error' : undefined}
          onChange={(e) => {
            setQuestion(e.target.value)
            setError('')
          }}
          dir="auto"
        />
        {similar.length ? (
          <div className="similar" aria-live="polite">
            <p className="similar-title">{d.suggestTitle}</p>
            <ul>
              {similar.map((f) => (
                <li key={f.number}>
                  <Link href={`/${locale}/fatwas/${f.number}`} target="_blank">
                    {f.title}
                  </Link>
                  <span className="small muted" dir="auto">
                    {f.question}
                  </span>
                </li>
              ))}
            </ul>
            <p className="small muted">{d.suggestHint}</p>
          </div>
        ) : null}
        {error ? (
          <p className="error" id="ask-error">
            {error}
          </p>
        ) : null}
      </div>
      <div className="field">
        <label htmlFor="ask-language">{d.language}</label>
        <select id="ask-language" value={language} onChange={(e) => setLanguage(e.target.value as Locale)}>
          <option value="en">English</option>
          <option value="ar">العربية</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="ask-email">{d.email}</label>
        <input
          id="ask-email"
          type="email"
          autoComplete="email"
          maxLength={254}
          value={email}
          aria-invalid={Boolean(emailError)}
          aria-describedby={emailError ? 'ask-email-help ask-email-error' : 'ask-email-help'}
          onChange={(e) => { setEmail(e.target.value); setEmailError('') }}
        />
        <p className="help" id="ask-email-help">{d.emailHelp}</p>
        {emailError ? <p className="error" id="ask-email-error">{emailError}</p> : null}
      </div>
      <Turnstile siteKey={siteKey} onToken={setToken} locale={locale} resetKey={checkRound} />
      <button className="btn" type="submit" disabled={state === 'busy'} style={{ marginTop: '1rem' }}>
        {state === 'busy' ? d.sending : d.submit}
      </button>
    </form>
  )
}
