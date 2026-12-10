'use client'

import Link from 'next/link'
import { useSyncExternalStore } from 'react'

import { t, type Locale } from '@/i18n/dictionary'
import { formatDate } from '@/lib/format'

// The private links of questions sent from this browser, so an asker who did not give an email
// can still find their way back. Kept only in this browser.

type Remembered = { path: string; excerpt: string; at: string }
const KEY = 'arruhayn-my-questions'
const EVENT = 'arruhayn-my-questions'

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? '[]'
  } catch {
    return '[]'
  }
}

export function rememberQuestion(entry: Remembered) {
  try {
    const list = JSON.parse(read()) as Remembered[]
    localStorage.setItem(KEY, JSON.stringify([entry, ...list.filter((q) => q.path !== entry.path)].slice(0, 20)))
    window.dispatchEvent(new Event(EVENT))
  } catch {
    // Private windows may refuse storage; the link was still shown.
  }
}

const subscribe = (callback: () => void) => {
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(EVENT, callback)
    window.removeEventListener('storage', callback)
  }
}

export function MyQuestions({ locale }: { locale: Locale }) {
  const raw = useSyncExternalStore(subscribe, read, () => '[]')
  let list: Remembered[] = []
  try {
    list = JSON.parse(raw) as Remembered[]
  } catch {
    list = []
  }
  if (!list.length) return null
  return (
    <section className="my-questions">
      <h2>{t(locale).track.yours}</h2>
      <ul>
        {list.map((q) => (
          <li key={q.path}>
            <Link href={q.path} dir="auto">
              {q.excerpt}
              {q.excerpt.length >= 120 ? '…' : ''}
            </Link>
            <span className="small muted">{formatDate(q.at, locale)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
