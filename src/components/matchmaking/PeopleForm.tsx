'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { post } from '@/components/readiness/post'
import type { Guardian, MasjidContact, People, Referral } from '@/matchmaking/people'
import type { Gender } from '@/readiness/bank'

const EMPTY_REF: Referral = { name: '', relationship: '', yearsKnown: null, phone: '', email: '', country: '', masjidLink: false, closeRelative: false, agreed: false }

// The wali (women) or representative (men), a masjid contact, and three referrals.
export function PeopleForm({ gender, saved, home, locked }: { gender: Gender; saved: People; home: string; locked: boolean }) {
  const router = useRouter()
  const [g, setG] = useState<Guardian>(saved.guardian)
  const [m, setM] = useState<MasjidContact>(saved.masjidContact)
  const [refs, setRefs] = useState<Referral[]>([0, 1, 2].map((i) => saved.referrals[i] ?? EMPTY_REF))
  const [problems, setProblems] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const woman = gender === 'female'
  const needsGuardian = woman || g.route === 'representative'

  const p = (k: string) => (problems[k] ? <p className="error">{problems[k]}</p> : null)
  const text = (label: string, value: string, on: (v: string) => void, k: string, type = 'text', help?: string) => (
    <div className="field">
      <label htmlFor={k}>{label}</label>
      <input id={k} type={type} value={value} maxLength={160} onChange={(e) => on(e.target.value)} />
      {help ? <p className="help">{help}</p> : null}
      {p(k)}
    </div>
  )
  const setRef = (i: number, patch: Partial<Referral>) => setRefs(refs.map((r, j) => (j === i ? { ...r, ...patch } : r)))

  async function save(done: boolean) {
    setBusy(true)
    setError('')
    const res = await post<{ problems?: Record<string, string> }>('/svc/matchmaking/profile', { action: 'people', people: { guardian: g, masjidContact: m, referrals: refs } })
    setBusy(false)
    if (!res.ok) return setError(res.data.error ?? 'Could not save. Please try again.')
    const found = res.data.problems ?? {}
    setProblems(found)
    if (Object.keys(found).length) return setError(`Saved. ${Object.keys(found).length} thing${Object.keys(found).length === 1 ? '' : 's'} still to complete before you can submit.`)
    if (done) {
      router.push(home)
      router.refresh()
    }
  }

  return (
    <fieldset className="stack" style={{ marginTop: '1.5rem', border: 0, padding: 0 }} disabled={locked}>
      <section className="card rd-fieldset">
        <h2 className="h-small">{woman ? 'Your wali' : 'Your representative'}</h2>
        <p className="help">
          {woman
            ? 'Your wali receives the man’s details and decides with you once you both accept. If you have no Muslim male guardian, choose an imam or qadi; the facilitator can help arrange one.'
            : 'Optional for men: a father, brother, uncle or trusted elder who joins the match room with you.'}
        </p>
        <div className="rd-options">
          {(woman
            ? [
                ['wali', 'My wali'],
                ['imam', 'An imam or qadi acting for me'],
              ]
            : [
                ['representative', 'I have a representative'],
                ['none', 'No representative'],
              ]
          ).map(([v, label]) => (
            <label key={v} className="rd-option">
              <input type="radio" name="route" checked={g.route === v} onChange={() => setG({ ...g, route: v as Guardian['route'] })} />
              <span>{label}</span>
            </label>
          ))}
        </div>
        {p('guardian.route')}
        {needsGuardian ? (
          <>
            {text('His name', g.name, (v) => setG({ ...g, name: v }), 'guardian.name')}
            {text(woman ? 'How he is related to you (or his role)' : 'How he is related to you', g.relationship, (v) => setG({ ...g, relationship: v }), 'guardian.relationship')}
            {text('Phone, with country code', g.phone, (v) => setG({ ...g, phone: v }), 'guardian.phone', 'tel')}
            {text('Email', g.email, (v) => setG({ ...g, email: v }), 'guardian.email', 'email', woman ? 'His private link is sent here when a match reaches him.' : undefined)}
            {text('Country he lives in', g.country, (v) => setG({ ...g, country: v }), 'guardian.country')}
            <label className="rd-check">
              <input type="checkbox" checked={g.agreed} onChange={(e) => setG({ ...g, agreed: e.target.checked })} />
              <span>He has agreed to be contacted by the facilitator.</span>
            </label>
            {p('guardian.agreed')}
          </>
        ) : null}
      </section>

      <section className="card rd-fieldset">
        <h2 className="h-small">Someone at your masjid</h2>
        <p className="help">The imam, or someone known there, who can confirm you attend. Seen only by the facilitator.</p>
        {text('Name', m.name, (v) => setM({ ...m, name: v }), 'masjidContact.name')}
        {text('Their role', m.role, (v) => setM({ ...m, role: v }), 'masjidContact.role')}
        {text('Phone, with country code', m.phone, (v) => setM({ ...m, phone: v }), 'masjidContact.phone', 'tel')}
      </section>

      <section className="card rd-fieldset">
        <h2 className="h-small">Three referrals</h2>
        <p className="help">
          Adults who have known you for at least two years. At least one connected to your masjid or a teacher, at most one close relative,
          and none a possible spouse. Only give people who agreed to be called.
        </p>
        {p('referrals')}
        {refs.map((r, i) => (
          <div key={i} className="mm-ref">
            <h3 className="h-small">Referral {i + 1}</h3>
            {text('Name', r.name, (v) => setRef(i, { name: v }), `referrals.${i}.name`)}
            {text('How they know you', r.relationship, (v) => setRef(i, { relationship: v }), `referrals.${i}.relationship`)}
            <div className="field">
              <label htmlFor={`referrals.${i}.yearsKnown`}>Years they have known you</label>
              <input
                id={`referrals.${i}.yearsKnown`}
                type="number"
                min={0}
                max={80}
                value={r.yearsKnown ?? ''}
                onChange={(e) => setRef(i, { yearsKnown: e.target.value === '' ? null : Number(e.target.value) })}
              />
              {p(`referrals.${i}.yearsKnown`)}
            </div>
            {text('Phone, with country code', r.phone, (v) => setRef(i, { phone: v }), `referrals.${i}.phone`, 'tel')}
            {text('Email', r.email, (v) => setRef(i, { email: v }), `referrals.${i}.email`, 'email')}
            {text('Country', r.country, (v) => setRef(i, { country: v }), `referrals.${i}.country`)}
            <label className="rd-check">
              <input type="checkbox" checked={r.masjidLink} onChange={(e) => setRef(i, { masjidLink: e.target.checked })} />
              <span>Connected to my masjid or a teacher</span>
            </label>
            <label className="rd-check">
              <input type="checkbox" checked={r.closeRelative} onChange={(e) => setRef(i, { closeRelative: e.target.checked })} />
              <span>A close relative</span>
            </label>
            <label className="rd-check">
              <input type="checkbox" checked={r.agreed} onChange={(e) => setRef(i, { agreed: e.target.checked })} />
              <span>They have agreed to be contacted</span>
            </label>
            {p(`referrals.${i}.agreed`)}
          </div>
        ))}
      </section>

      <div className="card rd-submit">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="rd-actions">
          <button className="btn secondary" type="button" onClick={() => save(false)} disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button className="btn" type="button" onClick={() => save(true)} disabled={busy}>
            Save and go back
          </button>
          <a className="btn ghost" href={home}>
            Back without saving
          </a>
        </div>
      </div>
    </fieldset>
  )
}
