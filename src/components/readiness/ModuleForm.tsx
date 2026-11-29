'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import type { Locale } from '@/i18n/dictionary'
import { itemsFor, moduleById, type Gender } from '@/readiness/bank'
import { checkAnswers, type Answer, type Answers, type Problems } from '@/readiness/rules'

import { ItemField } from './ItemField'
import { BASE, post } from './post'

type Props = { locale: Locale; moduleId: string; gender: Gender; saved: Answers }

export function ModuleForm({ locale, moduleId, gender, saved }: Props) {
  const router = useRouter()
  const mod = moduleById(moduleId)!
  const items = itemsFor(mod, gender)
  const [answers, setAnswers] = useState<Answers>(saved)
  const [problems, setProblems] = useState<Problems>({})
  const [honest, setHonest] = useState(false)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'submitting'>('idle')
  const [error, setError] = useState('')
  const dirty = useRef(false)

  const update = (id: string, patch: Partial<Answer>) => {
    dirty.current = true
    setAnswers((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
    setProblems((prev) => {
      if (!prev[id]) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  async function save(quiet = false) {
    if (!quiet) setState('saving')
    const res = await post('/svc/readiness/progress', { action: 'save', module: moduleId, answers })
    if (res.ok) {
      dirty.current = false
      setState('saved')
    } else {
      setState('idle')
      if (!quiet) setError(res.data.error ?? 'Could not save. Please try again.')
    }
  }

  // Saves the draft every minute while there are unsaved changes.
  useEffect(() => {
    const timer = setInterval(() => {
      if (dirty.current) void save(true)
    }, 60_000)
    return () => clearInterval(timer)
  })

  async function submit() {
    setError('')
    const found = checkAnswers(mod, gender, answers)
    if (!honest) found._honest = 'Confirm that these answers are your own and honest.'
    if (Object.keys(found).length) {
      setProblems(found)
      setError(`${Object.keys(found).length} thing${Object.keys(found).length === 1 ? '' : 's'} to fix before you can submit. They are marked below.`)
      void save(true)
      return
    }
    setState('submitting')
    const res = await post<{ problems?: Problems }>('/svc/readiness/progress', { action: 'submit', module: moduleId, answers, honest })
    if (!res.ok) {
      setState('idle')
      if (res.data.problems) setProblems(res.data.problems)
      return setError(res.data.error ?? 'Some answers need attention. They are marked below.')
    }
    router.refresh()
  }

  const asked = answers._askedParents ?? {}
  return (
    <div className="stack" style={{ marginTop: '1.5rem' }}>
      {mod.askedParents ? (
        <div className={`card rd-item ${problems._askedParents ? 'has-problem' : ''}`}>
          <p className="rd-q">Did you ask your parents the questions marked “(Ask them)”?</p>
          <div className="rd-options">
            {[
              ['yes', 'Yes, I asked them'],
              ['no', 'No, I could not'],
            ].map(([v, label]) => (
              <label key={v} className="rd-option">
                <input type="radio" name="asked" checked={asked.v === v} onChange={() => update('_askedParents', { v })} />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {asked.v === 'no' ? (
            <div className="rd-why">
              <label htmlFor="asked-why">Why not?</label>
              <textarea id="asked-why" className="short" value={asked.why ?? ''} onChange={(e) => update('_askedParents', { why: e.target.value })} />
            </div>
          ) : null}
          {problems._askedParents ? <p className="error">{problems._askedParents}</p> : null}
        </div>
      ) : null}

      {items.map((item) => (
        <ItemField key={item.id} item={item} answer={answers[item.id]} problem={problems[item.id]} update={update} />
      ))}

      {problems._nonNegotiables ? (
        <p className="error" role="alert">
          {problems._nonNegotiables}
        </p>
      ) : null}

      <div className="card rd-submit">
        <label className="rd-check">
          <input type="checkbox" checked={honest} onChange={(e) => setHonest(e.target.checked)} />
          <span>These answers are my own and honest.</span>
        </label>
        {problems._honest ? <p className="error">{problems._honest}</p> : null}
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="rd-actions">
          <button className="btn secondary" type="button" onClick={() => save()} disabled={state === 'saving' || state === 'submitting'}>
            {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Draft saved' : 'Save draft'}
          </button>
          <button className="btn" type="button" onClick={submit} disabled={state === 'submitting'}>
            {state === 'submitting' ? 'Submitting…' : 'Submit module'}
          </button>
          <a className="btn ghost" href={BASE(locale)}>
            Back to the programme
          </a>
        </div>
        <p className="help">Once submitted, a module cannot be changed. You will see its corrections straight away.</p>
      </div>
    </div>
  )
}
