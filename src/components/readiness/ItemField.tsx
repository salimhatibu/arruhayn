'use client'

import type { Answer } from '@/readiness/rules'
import { countWords, IMPORTANCE, isAnswered, TIER_WORDS, type ClientItem } from '@/readiness/shared'

export function WordCount({ text, need }: { text: string | undefined; need: number }) {
  const have = countWords(text)
  return (
    <p className={`rd-count ${have >= need ? 'is-met' : ''}`} aria-live="polite">
      {have} / {need} words{have >= need ? ' ✓' : ''}
    </p>
  )
}

type Props = {
  item: ClientItem
  answer: Answer | undefined
  problem?: string
  number?: number
  update: (id: string, patch: Partial<Answer>) => void
}

// One question, in any of the bank's formats. Used by the readiness modules and the matchmaking profile.
export function ItemField({ item, answer, problem, number, update }: Props) {
    const a = answer ?? {}
    const id = `q-${item.id}`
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
      <div key={item.id} className={`rd-item ${problem ? 'has-problem' : ''} ${isAnswered(a.v) ? 'is-answered' : ''}`} id={`item-${item.id}`}>
        <p className="rd-q" id={`${id}-label`}>
          {number ? (
            <span className="rd-num" aria-hidden="true">
              {number}
            </span>
          ) : null}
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
