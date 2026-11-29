'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { ItemField } from '@/components/readiness/ItemField'
import { post } from '@/components/readiness/post'
import { sectionById, sectionItems, sectionModule } from '@/matchmaking/bank'
import type { Gender } from '@/readiness/bank'
import { checkAnswers, type Answer, type Answers, type Problems } from '@/readiness/rules'

// One section of the matchmaking profile. Questions shared with readiness arrive filled in.
export function SectionForm({ sectionId, gender, saved, home, locked }: { sectionId: string; gender: Gender; saved: Answers; home: string; locked: boolean }) {
  const router = useRouter()
  const section = sectionById(sectionId)!
  const items = sectionItems(section, gender)
  const [answers, setAnswers] = useState<Answers>(saved)
  const [problems, setProblems] = useState<Problems>({})
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [error, setError] = useState('')

  const update = (id: string, patch: Partial<Answer>) => {
    setState('idle')
    setAnswers((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }))
    setProblems((prev) => {
      if (!prev[id]) return prev
      const next = { ...prev }
      delete next[id]
      return next
    })
  }

  async function save(done: boolean) {
    setError('')
    const found = checkAnswers(sectionModule(section, gender), gender, answers)
    setState('saving')
    const res = await post('/svc/matchmaking/profile', { action: 'save', section: sectionId, answers })
    if (!res.ok) {
      setState('idle')
      return setError(res.data.error ?? 'Could not save. Please try again.')
    }
    setState('saved')
    if (Object.keys(found).length) {
      setProblems(found)
      return setError(`Saved. ${Object.keys(found).length} thing${Object.keys(found).length === 1 ? '' : 's'} still to complete before you can submit. They are marked below.`)
    }
    if (done) {
      router.push(home)
      router.refresh()
    }
  }

  return (
    <fieldset className="stack" style={{ marginTop: '1.5rem', border: 0, padding: 0 }} disabled={locked}>
      {items.map((item) => (
        <ItemField key={item.id} item={item} answer={answers[item.id]} problem={problems[item.id]} update={update} />
      ))}
      {problems._nonNegotiables ? (
        <p className="error" role="alert">
          {problems._nonNegotiables}
        </p>
      ) : null}
      <div className="card rd-submit">
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="rd-actions">
          <button className="btn secondary" type="button" onClick={() => save(false)} disabled={state === 'saving'}>
            {state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Save'}
          </button>
          <button className="btn" type="button" onClick={() => save(true)} disabled={state === 'saving'}>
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
