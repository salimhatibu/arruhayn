'use client'

import { useRouteTransition } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useEffect, useId, useMemo, useRef, useState } from 'react'

import { Glyph } from './Glyph'
import type { NavSection } from './NavShell'
import { LIST_ICONS, sentence } from './listMeta'

// Search from anywhere (Ctrl or ⌘ K, or "/"): sections, things to create, and the documents
// themselves, by title or by fatwa number. Documents come from Payload's own API as the person
// signed in, so it finds only what they may open.

const OPEN = 'desk:find'
export const openPalette = () => window.dispatchEvent(new Event(OPEN))

type Hit = { key: string; group: string; label: string; note?: string; status?: string; href: string; icon?: string; plus?: boolean; external?: boolean }

// What staff most often start, offered before anything is typed.
const FIRST = ['fatwas', 'newsletters', 'classes', 'recordings', 'news']

const SOURCES: { slug: string; title: string; group: string; number?: string }[] = [
  { slug: 'fatwas', title: 'title', number: 'number', group: 'Fatwas' },
  { slug: 'questions', title: 'question', group: 'Questions' },
  { slug: 'newsletters', title: 'title', number: 'issue', group: 'Newsletters' },
  { slug: 'classes', title: 'title', group: 'Classes' },
  { slug: 'recordings', title: 'title', group: 'Recordings' },
  { slug: 'scholars', title: 'name', group: 'Scholars' },
]

async function findIn(source: (typeof SOURCES)[number], q: string, signal: AbortSignal): Promise<Hit[]> {
  const query = new URLSearchParams({ limit: source.slug === 'fatwas' ? '6' : '3', depth: '0' })
  query.set('where[or][0][' + source.title + '][like]', q)
  const digits = q.replace(/^#/, '')
  if (source.number && /^\d+$/.test(digits)) query.set(`where[or][1][${source.number}][equals]`, digits)
  for (const f of [source.title, 'status', source.number]) if (f) query.set(`select[${f}]`, 'true')
  const res = await fetch(`/api/${source.slug}?${query}`, { signal, credentials: 'include' })
  if (!res.ok) return []
  const { docs } = (await res.json()) as { docs: Record<string, unknown>[] }
  return docs.map((doc) => ({
    key: `${source.slug}-${doc.id}`,
    group: source.group,
    label: String(doc[source.title] ?? 'Untitled'),
    note: source.number && doc[source.number] != null ? `No. ${doc[source.number]}` : undefined,
    status: typeof doc.status === 'string' ? doc.status : undefined,
    href: `/admin/collections/${source.slug}/${doc.id}`,
    icon: LIST_ICONS[source.slug],
  }))
}

export function Palette({ sections, siteUrl }: { sections: NavSection[]; siteUrl: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const router = useRouter()
  const { startRouteTransition } = useRouteTransition()
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ q: string; hits: Hit[] }>({ q: '', hits: [] })
  const [at, setAt] = useState(0)
  const term = q.trim()

  const places = useMemo<Hit[]>(
    () => [
      ...sections.flatMap((s) =>
        s.items.flatMap((i) => (i.create ? [{ key: `new-${i.slug}`, group: 'Create', label: i.create.label, href: i.create.href, plus: true }] : [])),
      ),
      { key: 'home', group: 'Go to', label: 'Today', href: '/admin' },
      ...sections.flatMap((s) => s.items.map((i) => ({ key: `go-${i.slug}`, group: 'Go to', label: i.label, note: s.label, href: i.href, icon: i.icon }))),
      { key: 'site', group: 'Go to', label: 'The public site', href: siteUrl, external: true },
    ],
    [sections, siteUrl],
  )
  const visible = useMemo(() => new Set(sections.flatMap((s) => s.items.map((i) => i.slug))), [sections])

  const hits = useMemo(() => {
    if (!term) return [...FIRST.flatMap((slug) => places.filter((p) => p.key === `new-${slug}`)), ...places.filter((p) => p.group === 'Go to')]
    const words = term.toLowerCase().split(/\s+/)
    const near = places.filter((p) => words.every((w) => `${p.label} ${p.note ?? ''}`.toLowerCase().includes(w))).slice(0, 5)
    return [...found.hits, ...near]
  }, [term, places, found])
  const looking = Boolean(term) && found.q !== term

  useEffect(() => {
    const open = () => {
      if (dialog.current?.open) return
      setQ('')
      setAt(0)
      dialog.current?.showModal()
    }
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable="true"]')
      if ((e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) || (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey)) {
        // In the text editor Ctrl K makes a link, so it is left alone there.
        if ((e.target as HTMLElement).closest?.('[contenteditable="true"]')) return
        e.preventDefault()
        open()
      }
    }
    window.addEventListener(OPEN, open)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener(OPEN, open)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  useEffect(() => {
    if (!term) return
    const stop = new AbortController()
    const wait = setTimeout(async () => {
      const answers = await Promise.allSettled(SOURCES.filter((s) => visible.has(s.slug)).map((s) => findIn(s, term, stop.signal)))
      if (stop.signal.aborted) return
      setFound({ q: term, hits: answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : [])) })
      setAt(0)
    }, 160)
    return () => {
      clearTimeout(wait)
      stop.abort()
    }
  }, [term, visible])

  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [at])

  const go = (hit: Hit | undefined) => {
    if (!hit) return
    dialog.current?.close()
    if (hit.external) window.open(hit.href, '_blank', 'noreferrer')
    else startRouteTransition(() => router.push(hit.href))
  }
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (step && hits.length) {
      e.preventDefault()
      setAt((n) => (n + step + hits.length) % hits.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go(hits[at])
    }
  }

  return (
    <dialog ref={dialog} className="palette" aria-label="Search the desk" onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="palette__box">
        <div className="palette__field">
          <Glyph name="search" size={20} />
          <input
            // The dialog is only ever opened to type in it.
            autoFocus
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={hits[at] ? `${id}-${at}` : undefined}
            aria-label="Search by title or number"
            placeholder="A title, a fatwa number, or a page"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setAt(0)
            }}
            onKeyDown={onKeyDown}
            autoComplete="off"
            spellCheck={false}
          />
          <span className="nuqtas" data-on={looking || undefined} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <button type="button" className="palette__esc" onClick={() => dialog.current?.close()}>
            Esc
          </button>
        </div>
        <div className="palette__list" id={`${id}-list`} role="listbox" aria-label="Results" ref={list}>
          {hits.map((hit, i) => (
            <div key={hit.key} role="presentation">
              {hits[i - 1]?.group !== hit.group ? (
                <p className="palette__group" role="presentation">
                  {hit.group}
                </p>
              ) : null}
              <div id={`${id}-${i}`} role="option" aria-selected={i === at} className="palette__hit" onMouseMove={() => i !== at && setAt(i)} onClick={() => go(hit)}>
                <Glyph name={hit.plus ? 'plus' : hit.external ? 'out' : 'home'} d={hit.icon} />
                <span className="palette__label" dir="auto">
                  {hit.label}
                </span>
                {hit.status ? <span className={`status-pill status-pill--${hit.status}`}>{sentence(hit.status)}</span> : null}
                {hit.note ? <span className="palette__note">{hit.note}</span> : null}
              </div>
            </div>
          ))}
          {!hits.length ? <p className="palette__none">{looking ? 'Looking…' : `Nothing matches “${term}”.`}</p> : null}
        </div>
        <p className="palette__keys" aria-hidden="true">
          <kbd>↑</kbd>
          <kbd>↓</kbd> to move <kbd>↵</kbd> to open
        </p>
      </div>
    </dialog>
  )
}
