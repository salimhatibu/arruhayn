'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { post } from '@/components/readiness/post'

type Message = { id: number; role: string; author: string; body: string; at: string }

// The supervised match room: text only, every message logged and seen by everyone in the room.
export function Room({ messages, me, canSend, canEnd, token }: { messages: Message[]; me: string; canSend: boolean; canEnd: boolean; token?: string }) {
  const router = useRouter()
  const url = token ? '/svc/matchmaking/wali' : '/svc/matchmaking/room'
  const [text, setText] = useState('')
  const [concern, setConcern] = useState('')
  const [reporting, setReporting] = useState<number | 'general' | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function send(body: Record<string, unknown>) {
    setBusy(true)
    setError('')
    const res = await post(url, { ...body, ...(token ? { token } : {}) })
    setBusy(false)
    if (!res.ok) {
      setError(res.data.error ?? 'Something went wrong. Please try again.')
      return false
    }
    router.refresh()
    return true
  }

  return (
    <section className="stack">
      <ol className="mm-messages">
        {messages.length === 0 ? <li className="muted">No messages yet. The facilitator usually starts the conversation.</li> : null}
        {messages.map((m) => (
          <li key={m.id} className={`mm-msg ${m.role === me ? 'is-mine' : ''} ${m.role === 'facilitator' ? 'is-fac' : ''}`}>
            <p className="mm-msg-meta">
              <strong>{m.author}</strong> · {new Date(m.at).toLocaleString()}
              {m.role !== me ? (
                <button type="button" className="linkish" onClick={() => setReporting(m.id)}>
                  Report
                </button>
              ) : null}
            </p>
            <p style={{ whiteSpace: 'pre-line', margin: 0 }}>{m.body}</p>
          </li>
        ))}
      </ol>

      {canSend ? (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await send({ action: 'send', body: text })) setText('')
          }}
        >
          <label htmlFor="mm-text">Your message</label>
          <textarea id="mm-text" className="short" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          <p className="help">Text only. No photos, links to social media or private contact details. Everyone in the room reads every message.</p>
          <div>
            <button className="btn" type="submit" disabled={busy || !text.trim()}>
              {busy ? 'Sending…' : 'Send'}
            </button>
          </div>
        </form>
      ) : (
        <p className="notice">The room is closed for new messages at the moment.</p>
      )}

      {reporting !== null ? (
        <form
          className="card stack"
          onSubmit={async (e) => {
            e.preventDefault()
            if (await send({ action: 'report', body: concern, ...(typeof reporting === 'number' ? { message: reporting } : {}) })) {
              setConcern('')
              setReporting(null)
              setNotice('Thank you. The facilitator has been told and will look into it.')
            }
          }}
        >
          <label htmlFor="mm-concern">{typeof reporting === 'number' ? 'What is wrong with this message?' : 'What is the concern?'}</label>
          <textarea id="mm-concern" className="short" maxLength={2000} value={concern} onChange={(e) => setConcern(e.target.value)} />
          <p className="help">Only the facilitator sees this.</p>
          <div className="rd-actions">
            <button className="btn" type="submit" disabled={busy || !concern.trim()}>
              Send to the facilitator
            </button>
            <button className="btn ghost" type="button" onClick={() => setReporting(null)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p>
          <button type="button" className="linkish" onClick={() => setReporting('general')}>
            Raise a concern privately with the facilitator
          </button>
        </p>
      )}
      {notice ? <p className="notice">{notice}</p> : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      {canEnd ? (
        <p>
          <button
            type="button"
            className="btn ghost"
            disabled={busy}
            onClick={async () => {
              if (window.confirm('End this match? The room closes, and the two of you will not be suggested to each other again.')) await send({ action: 'end' })
            }}
          >
            End this match
          </button>
        </p>
      ) : null}
    </section>
  )
}
