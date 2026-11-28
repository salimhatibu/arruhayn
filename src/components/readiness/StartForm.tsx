'use client'

import { useRouter } from 'next/navigation'
import { useState, type FormEvent } from 'react'

import type { Locale } from '@/i18n/dictionary'
import { CONSENT_ITEMS } from '@/readiness/consent'

import { BASE, post } from './post'

type Props = {
  locale: Locale
  // Set once chosen; the question asks only when it is empty.
  gender: 'female' | 'male' | null
  initial: { fullName: string; dateOfBirth: string; country: string; city: string }
}

// Consent first, then gender, then the basic details.
export function StartForm({ locale, gender: lockedGender, initial }: Props) {
  const router = useRouter()
  const [consents, setConsents] = useState<Record<string, boolean>>({})
  const [gender, setGender] = useState<'female' | 'male' | ''>(lockedGender ?? '')
  const [details, setDetails] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const required = CONSENT_ITEMS.filter((c) => c.required)
  const allTicked = required.every((c) => consents[c.key])

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!allTicked) return setError('Tick every required box to continue.')
    if (!gender) return setError('Choose male or female.')
    setBusy(true)
    const res = await post('/svc/readiness/progress', { action: 'start', consents, gender, ...details })
    setBusy(false)
    if (!res.ok) return setError(res.data.error ?? 'Something went wrong. Please try again.')
    router.push(BASE(locale))
    router.refresh()
  }

  const set = (key: keyof typeof details) => (e: { target: { value: string } }) => setDetails({ ...details, [key]: e.target.value })

  return (
    <form onSubmit={submit} noValidate className="stack" style={{ marginTop: '1.5rem' }}>
      <fieldset className="card rd-fieldset">
        <legend>Your consent</legend>
        {CONSENT_ITEMS.map((c) => (
          <label key={c.key} className="rd-check">
            <input type="checkbox" checked={Boolean(consents[c.key])} onChange={(e) => setConsents({ ...consents, [c.key]: e.target.checked })} />
            <span>{c.label}</span>
          </label>
        ))}
      </fieldset>

      <fieldset className="card rd-fieldset" disabled={!allTicked}>
        <legend>Are you a man or a woman?</legend>
        <p className="help" style={{ marginTop: 0 }}>
          This decides which question set you answer: men and women answer mirrored questions. It cannot be changed later except by
          the facilitator.
        </p>
        {lockedGender ? (
          <p>
            <strong>{lockedGender === 'female' ? 'Woman' : 'Man'}</strong> (already set)
          </p>
        ) : (
          <div className="rd-options">
            {(['female', 'male'] as const).map((g) => (
              <label key={g} className="rd-option">
                <input type="radio" name="gender" value={g} checked={gender === g} onChange={() => setGender(g)} />
                <span>{g === 'female' ? 'Woman' : 'Man'}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <fieldset className="card rd-fieldset" disabled={!allTicked || !gender}>
        <legend>About you</legend>
        <div className="field">
          <label htmlFor="rd-full">Full name</label>
          <input id="rd-full" type="text" autoComplete="name" maxLength={160} value={details.fullName} onChange={set('fullName')} />
          <p className="help">Seen only by the facilitators.</p>
        </div>
        <div className="field">
          <label htmlFor="rd-dob">Date of birth</label>
          <input id="rd-dob" type="date" value={details.dateOfBirth} onChange={set('dateOfBirth')} />
          <p className="help">The programme is for people aged 18 and over.</p>
        </div>
        <div className="field">
          <label htmlFor="rd-country">Country where you live</label>
          <input id="rd-country" type="text" autoComplete="country-name" maxLength={80} value={details.country} onChange={set('country')} />
        </div>
        <div className="field">
          <label htmlFor="rd-city">City</label>
          <input id="rd-city" type="text" autoComplete="address-level2" maxLength={80} value={details.city} onChange={set('city')} />
        </div>
      </fieldset>

      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <button className="btn" type="submit" disabled={busy || !allTicked}>
          {busy ? 'Saving…' : 'Agree and continue'}
        </button>
      </div>
    </form>
  )
}
