'use client'

import type { Answers } from '@/readiness/rules'
import { isAnswered, type ClientItem } from '@/readiness/shared'

// A thin bar that stays under the masthead while a member answers: how many questions are
// answered, and a button that jumps to the next one still empty.
export function FormProgress({ items, answers }: { items: ClientItem[]; answers: Answers }) {
  const required = items.filter((i) => !i.optional)
  const done = required.filter((i) => isAnswered(answers[i.id]?.v)).length
  const next = required.find((i) => !isAnswered(answers[i.id]?.v))
  const pct = required.length ? Math.round((done / required.length) * 100) : 100
  return (
    <div className="rd-formbar" role="status" aria-live="polite">
      <div className="rd-formbar-text">
        <strong>
          {done} of {required.length}
        </strong>{' '}
        answered
      </div>
      <div className="rd-formbar-track" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
      {next ? (
        <button
          type="button"
          className="linkish rd-formbar-next"
          onClick={() => {
            const el = document.getElementById(`item-${next.id}`)
            el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            el?.querySelector<HTMLElement>('input, textarea, select')?.focus({ preventScroll: true })
          }}
        >
          Next unanswered
        </button>
      ) : (
        <span className="rd-formbar-done">All answered</span>
      )}
    </div>
  )
}
