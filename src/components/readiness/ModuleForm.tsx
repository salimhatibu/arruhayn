'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

import type { Locale } from '@/i18n/dictionary'
import { itemsFor, moduleById, TIER_WORDS, type Gender, type ResolvedItem } from '@/readiness/bank'
import { checkAnswers, countWords, IMPORTANCE, type Answer, type Answers, type Problems } from '@/readiness/rules'

import { BASE, post } from './post'

type Props = { locale: Locale; moduleId: string; gender: Gender; saved: Answers }

function WordCount({ text, need }: { text: string | undefined; need: number }) {
  const have = countWords(text)
  return (
    <p className={`rd-count ${have >= need ? 'is-met' : ''}`} aria-live="polite">
      {have} / {need} words{have >= need ? ' ✓' : ''}
    </p>
  )
}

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

  const field = (item: ResolvedItem) => {
    const a = answers[item.id] ?? {}
    const id = `q-${item.id}`
    const problem = problems[item.id]
    const options = item.options ?? []
    let input: React.ReactNode = null
    switch (item.format) {
      case 'text':
        input = <input id={id} type="text" maxLength={300} value={(a.v as string) ?? ''} onChange={(e) => update(item.id, { v: e.target.value })} dir="auto" />
        break
      case 'textarea':
        input = (
          <>
            <textarea id={id} value={(a.v as string) ?? ''} onChange={(e) => update(item.id, { v: e.target.value })} dir="auto" />
            <WordCount text={a.v as string} need={TIER_WORDS[item.minWords ?? 'S']} />
          </>
        )
        break
      case 'single':
      case 'knowledge':
      case 'scenario':
        input = (
          <div className="rd-options" role="radiogroup" aria-labelledby={`${id}-label`}>
            {options.map((o) => (
              <label key={o.value} className="rd-option">
                <input type="radio" name={id} value={o.value} checked={a.v === o.value} onChange={() => update(item.id, { v: o.value })} />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        )
        break
      case 'multi': {
        const chosen = Array.isArray(a.v) ? (a.v as string[]) : []
        input = (
          <div className="rd-options">
            {options.map((o) => (
              <label key={o.value} className="rd-option">
                <input
                  type="checkbox"
                  checked={chosen.includes(o.value)}
                  onChange={(e) => update(item.id, { v: e.target.checked ? [...chosen, o.value] : chosen.filter((x) => x !== o.value) })}
                />
                <span>{o.label}</span>
              </label>
            ))}
          </div>
        )
        break
      }
      case 'scale':
        input = (
          <div className="rd-scale" role="radiogroup" aria-labelledby={`${id}-label`}>
            <span className="help">Low</span>
            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
              <label key={n} className="rd-scale-step">
                <input type="radio" name={id} checked={a.v === n} onChange={() => update(item.id, { v: n })} />
                <span>{n}</span>
              </label>
            ))}
            <span className="help">High</span>
          </div>
        )
        break
      case 'number':
        input = (
          <div className="rd-inline">
            <input
              id={id}
              type="number"
              inputMode="numeric"
              min={item.range?.min}
              max={item.range?.max}
              value={typeof a.v === 'number' ? a.v : ''}
              onChange={(e) => update(item.id, { v: e.target.value === '' ? null : Number(e.target.value) })}
            />
            <span>{item.range?.unit}</span>
          </div>
        )
        break
      case 'range': {
        const [lo, hi] = Array.isArray(a.v) && a.v.length === 2 ? (a.v as [number, number]) : [NaN, NaN]
        const setPart = (index: 0 | 1, value: string) => {
          const next: [number, number] = [lo, hi]
          next[index] = value === '' ? NaN : Number(value)
          update(item.id, { v: next.some((n) => Number.isNaN(n)) ? (next.map((n) => (Number.isNaN(n) ? null : n)) as never) : next })
        }
        input = (
          <div className="rd-inline">
            <label className="rd-sr" htmlFor={`${id}-from`}>
              From
            </label>
            <input id={`${id}-from`} type="number" inputMode="numeric" min={item.range?.min} max={item.range?.max} value={Number.isNaN(lo) || lo === null ? '' : lo} onChange={(e) => setPart(0, e.target.value)} />
            <span>to</span>
            <label className="rd-sr" htmlFor={`${id}-to`}>
              To
            </label>
            <input id={`${id}-to`} type="number" inputMode="numeric" min={item.range?.min} max={item.range?.max} value={Number.isNaN(hi) || hi === null ? '' : hi} onChange={(e) => setPart(1, e.target.value)} />
            <span>{item.range?.unit}</span>
          </div>
        )
        break
      }
    }
    const whyTier = item.format === 'scenario' ? (item.minWords ?? 'M') : item.why
    return (
      <div key={item.id} className={`rd-item ${problem ? 'has-problem' : ''}`} id={`item-${item.id}`}>
        <p className="rd-q" id={`${id}-label`}>
          <span className="rd-id">{item.id}</span>
          {['text', 'textarea', 'number'].includes(item.format) ? <label htmlFor={id}>{item.text}</label> : <span>{item.text}</span>}
          {item.optional ? <span className="muted small"> (optional)</span> : null}
        </p>
        {item.help ? <p className="help">{item.help}</p> : null}
        {input}
        {whyTier ? (
          <div className="rd-why">
            <label htmlFor={`${id}-why`}>{item.format === 'scenario' ? 'Explain your choice' : 'Why?'}</label>
            <textarea id={`${id}-why`} className="short" value={a.why ?? ''} onChange={(e) => update(item.id, { why: e.target.value })} dir="auto" />
            <WordCount text={a.why} need={TIER_WORDS[whyTier]} />
          </div>
        ) : null}
        {item.importance ? (
          <div className="rd-why">
            <label htmlFor={`${id}-imp`}>How important is this to you?</label>
            <select id={`${id}-imp`} value={a.imp ?? ''} onChange={(e) => update(item.id, { imp: e.target.value as Answer['imp'] })}>
              <option value="">Choose…</option>
              {IMPORTANCE.map((i) => (
                <option key={i.value} value={i.value}>
                  {i.label}
                </option>
              ))}
            </select>
          </div>
        ) : null}
        {problem ? (
          <p className="error" role="alert">
            {problem}
          </p>
        ) : null}
      </div>
    )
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

      {items.map(field)}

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
